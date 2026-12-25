import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';

process.env.DEMO_MODE = 'true'; // read when the app loads, so everything else is imported after it
const { connectDatabase, DEMO_DATABASE } = await import('../src/config/database.js');
const { User } = await import('../src/models/User.js');
const { DEMO_PASSWORD } = await import('../src/seed/demoData.js');
const { resetDemo } = await import('../src/services/demoService.js');
const { api, startDatabase, stopDatabase } = await import('./helpers.js');

before(startDatabase);
after(stopDatabase);
beforeEach(resetDemo);

const HOUR_MS = 60 * 60 * 1000;

async function enter() {
  const { status, body } = await api.post('/api/demo');
  assert.equal(status, 201);
  return { ...body, headers: { Authorization: `Bearer ${body.token}` } };
}
const isLoggedIn = async ({ headers }) => (await api.get('/api/auth/me').set(headers)).status === 200;

function bookingFor(server, minutesFromNow = 0) {
  const start = Math.floor(Date.now() / (30 * 60 * 1000)) * 30 * 60 * 1000 + minutesFromNow * 60 * 1000;
  return { serverId: server.id, start: new Date(start), end: new Date(start + 30 * 60 * 1000), purpose: 'Trying it' };
}
async function findServer(guest, name) {
  const day = { from: new Date().toISOString(), to: new Date(Date.now() + 24 * HOUR_MS).toISOString() };
  const { body } = await api.get('/api/board').query(day).set(guest.headers);
  return body.servers.find((server) => server.name === name);
}

test('a visitor comes in without an account, as a developer and not as an admin', async () => {
  const guest = await enter();
  assert.match(guest.user.name, /^Guest \d{4}$/);
  assert.equal(guest.user.role, 'developer');
  assert.equal((await api.get('/api/users').set(guest.headers)).status, 403);
  assert.equal((await api.post('/api/invites').set(guest.headers).send({ name: 'Me' })).status, 403);
});

test('a guest books a free server, and is refused one that Priya has', async () => {
  const guest = await enter();
  const free = await api.post('/api/bookings').set(guest.headers).send(bookingFor(await findServer(guest, 'QA 2')));
  assert.equal(free.status, 201);
  const taken = await api.post('/api/bookings').set(guest.headers).send(bookingFor(await findServer(guest, 'Staging')));
  assert.equal(taken.status, 409);
  assert.equal(taken.body.details.conflict.user.name, 'Priya');
});

test("two guests are two people, so one can't release the other's booking", async () => {
  const [first, second] = [await enter(), await enter()];
  assert.notEqual(first.user.id, second.user.id);
  const { body } = await api.post('/api/bookings').set(first.headers).send(bookingFor(await findServer(first, 'QA 2')));
  const bookingId = body.booking?.id ?? body.id;
  assert.ok(bookingId);
  assert.equal((await api.post(`/api/bookings/${bookingId}/release`).set(second.headers)).status, 403);
});

test("the public demo password doesn't open the admin's account, and nothing opens a guest's", async () => {
  const guest = await enter();
  for (const [email, password] of [['admin@example.com', DEMO_PASSWORD], [guest.user.email, 'none']]) {
    assert.equal((await api.post('/api/auth/login').send({ email, password })).status, 401);
  }
});

test('the first visitor after an hour gets new data, and earlier ones are logged out', async (t) => {
  const early = await enter();
  await enter();
  assert.equal(await isLoggedIn(early), true); // a second visitor alone changes nothing

  const later = Date.now() + HOUR_MS;
  t.mock.method(Date, 'now', () => later);
  const guests = await Promise.all([enter(), enter(), enter()]); // together, so they share one reset
  assert.equal(await isLoggedIn(early), false);
  assert.deepEqual(await Promise.all(guests.map(isLoggedIn)), [true, true, true]);
  assert.equal(await User.countDocuments(), 3 + 3); // the made-up people and these guests
});

test('the demo ignores the database in the address, and never empties another one', async () => {
  const { host, port } = mongoose.connection;
  const address = `mongodb://${host}:${port}/real-team`;
  // Not through mongoose, because its disconnect() would close this connection too.
  const real = await mongoose.mongo.MongoClient.connect(address);
  const people = real.db().collection('users');
  await people.insertOne({ name: 'A real person' });
  try {
    await mongoose.disconnect();
    await connectDatabase(address);
    assert.equal(mongoose.connection.name, DEMO_DATABASE);
    await resetDemo();
    assert.equal(await people.countDocuments(), 1);

    // Even if someone changes how the app connects one day.
    await mongoose.disconnect();
    await mongoose.connect(address);
    await assert.rejects(resetDemo(), /only empties the database "envault-demo", not "real-team"/);
    assert.equal(await people.countDocuments(), 1);
  } finally {
    await real.close();
    await mongoose.disconnect();
    await connectDatabase(address);
  }
});

// Last, because it uses up the changes that everybody shares.
test('a script that floods the demo is stopped, and looking still works', async () => {
  const guest = await enter();
  let status;
  for (let i = 0; i < 310 && status !== 429; i += 1) {
    ({ status } = await api.post('/api/bookings').set(guest.headers).send({}));
  }
  assert.equal(status, 429);
  assert.equal(await isLoggedIn(guest), true);
});
