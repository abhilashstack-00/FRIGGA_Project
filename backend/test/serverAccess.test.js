import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { SLOT_MS } from '../src/config/bookingRules.js';
import { TestServer } from '../src/models/TestServer.js';
import { slotStart } from '../src/utils/slots.js';
import { api, clearDatabase, createServer, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

// A public key is its type, with the length in front, and then the key's own bytes.
function makeSshKey(letter) {
  const type = 'ssh-ed25519';
  const length = Buffer.from([0, 0, 0, type.length]);
  return `${type} ${Buffer.concat([length, Buffer.from(type), Buffer.from(letter.repeat(36))]).toString('base64')}`;
}

async function createPerson(admin, name) {
  const person = await createUser(name);
  const sshKey = makeSshKey(name[0]);
  const serverAccount = name.toLowerCase();
  const saved = await api.patch('/api/auth/me').set(person.headers).send({ sshKey: `${sshKey} ${name} laptop\n` });
  assert.equal(saved.body.user.sshKey, sshKey);
  const named = await api.patch(`/api/users/${person.id}`).set(admin.headers).send({ serverAccount });
  assert.equal(named.status, 200);
  return { ...person, line: `${serverAccount} ${sshKey}\n` };
}

async function createGuardedServer(admin, name) {
  const id = await createServer(name);
  const { accessKey } = (await api.post(`/api/servers/${id}/access-key`).set(admin.headers)).body;
  return { id, accessKey };
}

const book = (user, serverId, from = 0) => {
  const start = new Date(slotStart(new Date()).getTime() + from * SLOT_MS);
  const end = new Date(start.getTime() + 2 * SLOT_MS);
  return api.post('/api/bookings').set(user.headers).send({ serverId, start, end, purpose: 'Release check' });
};
const whoMayLogIn = (accessKey) => api.get('/api/server-access').set('Authorization', `Bearer ${accessKey}`);

test('only the person who has the server now may log in to it', async () => {
  const admin = await createUser('Asha', 'admin');
  const priya = await createPerson(admin, 'Priya');
  const rahul = await createPerson(admin, 'Rahul');
  const staging = await createGuardedServer(admin, 'Staging');
  const qa = await createGuardedServer(admin, 'QA 1');
  assert.equal((await whoMayLogIn(staging.accessKey)).text, 'nobody\n');

  await book(rahul, staging.id, 2); // starts in about an hour
  assert.equal((await whoMayLogIn(staging.accessKey)).text, 'nobody\n');

  const { booking } = (await book(priya, staging.id)).body;
  assert.equal((await whoMayLogIn(staging.accessKey)).text, priya.line);
  assert.equal((await whoMayLogIn(qa.accessKey)).text, 'nobody\n'); // each key opens one server

  await api.post(`/api/bookings/${booking.id}/release`).set(priya.headers);
  assert.equal((await whoMayLogIn(staging.accessKey)).text, 'nobody\n');
  await book(rahul, staging.id);
  assert.equal((await whoMayLogIn(staging.accessKey)).text, rahul.line);
});

test('a booking without an SSH key or a server account opens nothing', async () => {
  const admin = await createUser('Asha', 'admin');
  const priya = await createPerson(admin, 'Priya');
  const staging = await createGuardedServer(admin, 'Staging');
  await book(priya, staging.id);

  await api.patch('/api/auth/me').set(priya.headers).send({ sshKey: '' });
  assert.equal((await whoMayLogIn(staging.accessKey)).text, 'nobody\n');
  await api.patch('/api/auth/me').set(priya.headers).send({ sshKey: makeSshKey('P') });
  assert.equal((await whoMayLogIn(staging.accessKey)).text, priya.line);
  await api.patch(`/api/users/${priya.id}`).set(admin.headers).send({ serverAccount: '' });
  assert.equal((await whoMayLogIn(staging.accessKey)).text, 'nobody\n');
});

test('old keys, removed servers and login tokens are refused', async () => {
  const admin = await createUser('Asha', 'admin');
  const { id, accessKey } = await createGuardedServer(admin, 'Staging');
  const token = admin.headers.Authorization.split(' ')[1];
  assert.equal((await api.get('/api/server-access')).status, 401);
  assert.equal((await whoMayLogIn(token)).status, 401);

  const newer = (await api.post(`/api/servers/${id}/access-key`).set(admin.headers)).body.accessKey;
  assert.equal((await whoMayLogIn(accessKey)).status, 401);
  assert.equal((await whoMayLogIn(newer)).status, 200);
  assert.ok(!JSON.stringify(await TestServer.findById(id).select('+accessKeyHash')).includes(newer));

  await api.delete(`/api/servers/${id}`).set(admin.headers);
  assert.equal((await whoMayLogIn(newer)).status, 401);
});

test('only a single plain public key is saved', async () => {
  const priya = await createUser('Priya');
  const save = (sshKey) => api.patch('/api/auth/me').set(priya.headers).send({ sshKey });
  const good = makeSshKey('P');
  assert.equal((await save(good)).status, 200);
  for (const bad of [
    'hello',
    'ssh-ed25519 AAAA',
    good.replace('ssh-ed25519', 'ssh-rsa'),
    `command="sh" ${good}`,
    `${good}\n${makeSshKey('R')}`,
    `${good} laptop\nroot ${good}`,
    '-----BEGIN OPENSSH PRIVATE KEY-----',
    { $ne: null },
    [good],
    null,
  ]) {
    assert.equal((await save(bad)).status, 400, JSON.stringify(bad));
  }
  assert.match((await save('-----BEGIN OPENSSH PRIVATE KEY-----')).body.message, /private key/);
  assert.equal((await api.get('/api/auth/me').set(priya.headers)).body.user.sshKey, good); // still the first one
});

test('only admins set server accounts, and two people cannot share one', async () => {
  const admin = await createUser('Asha', 'admin');
  const priya = await createPerson(admin, 'Priya');
  const rahul = await createUser('Rahul');
  const setAccount = (by, id, serverAccount) => api.patch(`/api/users/${id}`).set(by.headers).send({ serverAccount });

  assert.equal((await setAccount(rahul, rahul.id, 'rahul')).status, 403);
  assert.equal((await api.get('/api/users').set(rahul.headers)).status, 403);
  await api.patch('/api/auth/me').set(rahul.headers).send({ githubUsername: 'rahul', serverAccount: 'root' });
  assert.equal((await api.get('/api/auth/me').set(rahul.headers)).body.user.serverAccount, '');

  assert.equal((await setAccount(admin, rahul.id, 'priya')).status, 409);
  for (const bad of ['Rahul', 'ra hul', 'rahul\nroot', '1rahul', '-rahul', 'r'.repeat(33), undefined, { $ne: null }]) {
    assert.equal((await setAccount(admin, rahul.id, bad)).status, 400, bad);
  }
  assert.equal((await setAccount(admin, rahul.id, 'rahul')).status, 200);
  assert.equal((await setAccount(admin, priya.id, '')).status, 200);
  const { users } = (await api.get('/api/users').set(admin.headers)).body;
  assert.deepEqual(users.map(({ name, serverAccount, hasSshKey }) => [name, serverAccount, hasSshKey]), [
    ['Asha', '', false], ['Priya', '', true], ['Rahul', 'rahul', false],
  ]);
});
