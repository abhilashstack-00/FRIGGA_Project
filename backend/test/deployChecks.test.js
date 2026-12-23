import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { after, before, beforeEach, test } from 'node:test';
import { app } from '../src/app.js';
import { SLOT_MS } from '../src/config/bookingRules.js';
import { env } from '../src/config/env.js';
import { LogEntry } from '../src/models/LogEntry.js';
import { slotStart } from '../src/utils/slots.js';
import { api, clearDatabase, createServer, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

async function bookNow(user, serverId, { from = 0 } = {}) {
  const start = new Date(slotStart(new Date()).getTime() + from * SLOT_MS);
  const end = new Date(start.getTime() + 2 * SLOT_MS);
  const reply = await api.post('/api/bookings').set(user.headers).send({ serverId, start, end, purpose: 'Release check' });
  assert.equal(reply.status, 201);
  return reply.body.booking;
}

const deploy = (body, key = env.deployKey) =>
  api.post('/api/deploy-checks').set({ Authorization: `Bearer ${key}` }).send(body);

test('only the person who has the server now may deploy to it', async () => {
  const priya = await createUser('Priya');
  await createUser('Rahul');
  await bookNow(priya, await createServer('Staging'));

  const allowed = await deploy({ server: 'Staging', person: 'priya@example.com' });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.body.booking.user.name, 'Priya');

  const stopped = await deploy({ server: 'Staging', person: 'rahul@example.com' });
  assert.equal(stopped.status, 409);
  assert.equal(stopped.body.details.conflict.user.name, 'Priya');

  const entries = await LogEntry.find({ action: /^deploy/ }).sort({ number: 1 }).lean();
  assert.deepEqual(entries.map((entry) => [entry.person, entry.action, entry.otherPerson]), [
    ['Priya', 'deploy allowed', null],
    ['Rahul', 'deploy stopped', 'Priya'],
  ]);
});

test('nobody may deploy without a booking that is running now', async () => {
  const priya = await createUser('Priya');
  const staging = await createServer('Staging');
  const body = { server: 'Staging', person: 'priya@example.com' };
  assert.match((await deploy(body)).body.message, /nobody has staging booked/i);

  await bookNow(priya, staging, { from: 2 }); // starts in about an hour
  assert.equal((await deploy(body)).status, 409);

  const booking = await bookNow(priya, staging);
  assert.equal((await deploy(body)).status, 200);
  await api.post(`/api/bookings/${booking.id}/release`).set(priya.headers);
  assert.equal((await deploy(body)).status, 409);
});

test('a GitHub username works in place of the email, in any case', async () => {
  const priya = await createUser('Priya');
  const rahul = await createUser('Rahul');
  await bookNow(priya, await createServer('Staging'));
  const save = (user, githubUsername) => api.patch('/api/auth/me').set(user.headers).send({ githubUsername });

  assert.equal((await deploy({ server: 'staging', person: 'priya-demo' })).status, 404);
  assert.equal((await save(priya, ' Priya-Demo ')).body.user.githubUsername, 'priya-demo');
  assert.equal((await deploy({ server: 'STAGING', person: 'PRIYA-demo' })).status, 200);

  assert.equal((await save(rahul, 'priya-demo')).status, 409);
  assert.equal((await save(rahul, 'not a name')).status, 400);
  assert.equal((await save(rahul, { $ne: null })).status, 400);
  assert.equal((await save(rahul, undefined)).status, 400);

  // Once Priya gives the name up, it is free, and two people can both have none.
  assert.equal((await save(priya, '')).body.user.githubUsername, '');
  assert.equal((await save(rahul, '   ')).body.user.githubUsername, '');
  assert.equal((await save(rahul, 'priya-demo')).status, 200);
});

test('a wrong key, a login token and strange input are all refused', async () => {
  const priya = await createUser('Priya');
  await bookNow(priya, await createServer('Staging'));
  const body = { server: 'Staging', person: 'priya@example.com' };

  assert.equal((await deploy(body, 'wrong')).status, 401);
  assert.equal((await api.post('/api/deploy-checks').send(body)).status, 401);
  assert.equal((await api.post('/api/deploy-checks').set(priya.headers).send(body)).status, 401);
  assert.equal((await deploy({ server: 'Nope', person: 'priya@example.com' })).status, 404);
  assert.equal((await deploy({ server: { $ne: null }, person: { $ne: null } })).status, 400);
  assert.equal((await deploy({})).status, 400);
  // The deploy key opens nothing else.
  assert.equal((await api.get('/api/board').set({ Authorization: `Bearer ${env.deployKey}` })).status, 401);
});

test('without a key set, every check is refused', async (t) => {
  const { deployKey } = env;
  t.after(() => { env.deployKey = deployKey; });
  env.deployKey = null;
  assert.equal((await deploy({ server: 'Staging', person: 'priya@example.com' }, 'null')).status, 401);
});

test('the script ends with 0 when allowed and 1 in every other case', async (t) => {
  const priya = await createUser('Priya');
  await createUser('Rahul');
  await bookNow(priya, await createServer('Staging'));
  const listener = app.listen(0);
  t.after(() => listener.close());

  const run = (args, settings) => new Promise((resolve) => {
    const address = `http://localhost:${listener.address().port}/`;
    execFile(process.execPath, ['../deploy-check.mjs', ...args], {
      env: { ...process.env, GITHUB_ACTOR: '', ENVBOOK_URL: address, ...settings },
    }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, text: stdout + stderr }));
  });

  const [allowed, stopped, wrongKey, unreachable, missing] = await Promise.all([
    run(['Staging', 'priya@example.com']),
    run(['Staging', 'rahul@example.com']),
    run(['Staging', 'priya@example.com'], { ENVBOOK_DEPLOY_KEY: 'wrong' }),
    run(['Staging', 'priya@example.com'], { ENVBOOK_URL: 'http://localhost:1' }),
    run(['Staging']),
  ]);
  assert.deepEqual([allowed.code, stopped.code, wrongKey.code, unreachable.code, missing.code], [0, 1, 1, 1, 1]);
  assert.match(allowed.text, /^ALLOWED: Priya has Staging until/);
  assert.match(stopped.text, /^STOPPED: Priya has Staging until .* for "Release check"/);
  assert.match(wrongKey.text, /deploy key/);
  assert.match(unreachable.text, /didn't answer/);
  assert.match(missing.text, /Say which server/);
});
