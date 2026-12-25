// Tries the login guard with real SSH logins, on a practice server in Docker.
//
//   docker build -t envault-practice -f practice/Dockerfile .
//   node practice/test.mjs
//
// Start a fresh backend with its demo data first: in it, Priya has Staging right now.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const PORT = process.env.ENVAULT_PORT || 5000;
const SSH_PORT = '2222';
const SERVER = 'envault-practice-test';
const PASSWORD = 'demo-password'; // of the demo accounts, see backend/src/seed/demoData.js

async function api(method, path, { token, body } = {}) {
  const response = await fetch(`http://localhost:${PORT}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = response.status === 204 ? null : await response.json();
  assert.ok(response.ok, `${method} ${path}: ${data?.message}`);
  return data;
}
const logIn = async (email) => (await api('POST', '/auth/login', { body: { email, password: PASSWORD } })).token;

const folder = await mkdtemp(join(tmpdir(), 'envault-guard-'));
const keyFile = (name) => join(folder, name);

async function makeSshKey(name) {
  await run('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', keyFile(name)]);
  return (await readFile(`${keyFile(name)}.pub`, 'utf8')).trim();
}

// 127.0.0.1 and not localhost, because Windows first tries IPv6 and waits 2 seconds for it.
const sshArguments = (account, command, key = account) => [
  '-p', SSH_PORT, '-i', keyFile(key), '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes',
  '-o', 'StrictHostKeyChecking=no', '-o', `UserKnownHostsFile=${join(folder, 'known_hosts')}`,
  `${account}@127.0.0.1`, command,
];

// Runs a command on the practice server. Resolves to what it printed.
const ssh = async (...login) => (await run('ssh', sshArguments(...login))).stdout.trim();

// Logs in and stays there. Resolves once the person is in, with a promise for the end.
async function openSession(account) {
  const session = spawn('ssh', sshArguments(account, 'echo in; exec sleep 600'));
  const ended = once(session, 'exit');
  await Promise.race([once(session.stdout, 'data'), ended]);
  assert.equal(session.exitCode, null, `${account} could not log in`);
  return { session, ended };
}
const allowed = async (account, key) => assert.equal(await ssh(account, 'whoami', key), account);
const refused = (account, key) => assert.rejects(ssh(account, 'whoami', key), /Permission denied/);
const inServer = (...command) => run('docker', ['exec', SERVER, ...command]);

async function check(what, action) {
  await action();
  console.log(`ok   ${what}`);
}

try {
  const [admin, priya, rahul] = await Promise.all(
    ['admin@example.com', 'priya@example.com', 'rahul@example.com'].map(logIn)
  );
  await api('PATCH', '/auth/me', { token: priya, body: { sshKey: await makeSshKey('priya') } });
  await api('PATCH', '/auth/me', { token: rahul, body: { sshKey: await makeSshKey('rahul') } });
  const adminKey = await makeSshKey('admin');

  const staging = (await api('GET', '/board', { token: admin })).servers.find(({ name }) => name === 'Staging');
  const { accessKey } = await api('POST', `/servers/${staging.id}/access-key`, { token: admin });

  await run('docker', [
    'run', '--detach', '--name', SERVER, '--publish', `127.0.0.1:${SSH_PORT}:22`,
    '--add-host', 'host.docker.internal:host-gateway',
    '--env', `ENVAULT_URL=http://host.docker.internal:${PORT}`, '--env', `ENVAULT_SERVER_KEY=${accessKey}`,
    'envault-practice',
  ]);
  for (let tries = 0; !(await run('docker', ['logs', SERVER])).stdout.includes('is ready'); tries += 1) {
    assert.ok(tries < 30, 'The practice server did not start. Look at: docker logs');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  // The admin isn't in the envault group, and keeps a normal key file.
  await inServer('install', '-d', '-o', 'admin', '-m', '700', '/home/admin/.ssh');
  await inServer('sh', '-c', `echo '${adminKey}' > /home/admin/.ssh/authorized_keys`);
  // Someone could try to leave their own key behind for later.
  const rahulKey = await readFile(`${keyFile('rahul')}.pub`, 'utf8');
  await inServer('install', '-d', '-o', 'rahul', '-m', '700', '/home/rahul/.ssh');
  await inServer('sh', '-c', `echo '${rahulKey.trim()}' > /home/rahul/.ssh/authorized_keys`);

  await check('Priya has Staging and can log in', () => allowed('priya'));
  await check('Rahul is refused, even with a key file of his own on the server', () => refused('rahul'));
  await check("Rahul's key doesn't open Priya's account", () => refused('priya', 'rahul'));
  await check("Priya's key doesn't open Rahul's account", () => refused('rahul', 'priya'));
  await check('the admin gets in without a booking', () => allowed('admin'));

  // Both plan the same job. What cron did with them is checked at the end, because it starts jobs
  // on the full minute.
  const planJob = (account) => ssh(account, `echo "* * * * * touch /tmp/job-of-${account}" | crontab -`);
  await Promise.all([planJob('priya'), planJob('admin')]);
  const hasRun = (account) => inServer('test', '-e', `/tmp/job-of-${account}`).then(() => true, () => false);

  await check("people on the server can't read its login key", () =>
    assert.rejects(ssh('priya', 'cat /etc/envault-guard.conf'), /Permission denied/));

  await check('without Envault, only the admin can log in, and open sessions stay', async () => {
    const { session } = await openSession('priya');
    await inServer('sed', '-i.bak', 's/^ENVAULT_URL=.*/ENVAULT_URL=http:\\/\\/localhost:9/', '/etc/envault-guard.conf');
    await refused('priya');
    await allowed('admin');
    await assert.rejects(inServer('envault-guard', 'close-sessions'));
    assert.equal(session.exitCode, null);
    session.kill();
    await inServer('mv', '/etc/envault-guard.conf.bak', '/etc/envault-guard.conf');
    await inServer('chown', 'root:envault-guard', '/etc/envault-guard.conf');
    await allowed('priya');
  });

  await check('after Priya releases Staging, her session and what she left running end', async () => {
    await ssh('priya', 'nohup sleep 600 > /dev/null 2>&1 &');
    const { ended } = await openSession('priya');
    const booking = staging.currentBooking;
    assert.equal(booking.user.name, 'Priya');
    await api('POST', `/bookings/${booking.id}/release`, { token: priya });
    const releasedAt = Date.now();
    await refused('priya');
    await ended;
    console.log(`     (${Math.round((Date.now() - releasedAt) / 1000)} seconds after the release)`);
    await assert.rejects(inServer('pgrep', '-u', 'priya')); // nothing of hers is left
  });

  await check('Rahul books Staging and can log in, and Priya cannot', async () => {
    const slot = 30 * 60 * 1000;
    const start = new Date(Math.floor(Date.now() / slot) * slot);
    const body = { serverId: staging.id, start, end: new Date(start.getTime() + slot), purpose: 'Login guard test' };
    await api('POST', '/bookings', { token: rahul, body });
    await allowed('rahul');
    await refused('priya');
  });

  await check("cron starts the job of the admin, but never the one that Priya planned", async () => {
    for (let tries = 0; !(await hasRun('admin')); tries += 1) {
      assert.ok(tries < 70, "The admin's job never started, so this shows nothing about Priya's");
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
    assert.equal(await hasRun('priya'), false);
  });
} finally {
  await run('docker', ['rm', '--force', SERVER]).catch(() => {});
  await rm(folder, { recursive: true, force: true });
}
