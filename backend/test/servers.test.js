import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { SLOT_MS } from '../src/config/bookingRules.js';
import { Booking } from '../src/models/Booking.js';
import { TestServer } from '../src/models/TestServer.js';
import { User } from '../src/models/User.js';
import { slotStart } from '../src/utils/slots.js';
import { api, clearDatabase, createServer, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

function book(user, serverId) {
  const start = slotStart(new Date());
  const end = new Date(start.getTime() + 2 * SLOT_MS);
  return api.post('/api/bookings').set(user.headers).send({ serverId, start, end, purpose: 'Release check' });
}
const bookNow = async (...details) => assert.equal((await book(...details)).status, 201);
const remove = (admin, serverId) => api.delete(`/api/servers/${serverId}`).set(admin.headers);

test('an admin can add a server, and it shows on the board as free', async () => {
  const admin = await createUser('Asha', 'admin');
  const added = await api.post('/api/servers').set(admin.headers).send({ name: 'Staging' });
  assert.equal(added.status, 201);

  const board = await api.get('/api/board').set(admin.headers);
  assert.equal(board.body.servers.length, 1);
  assert.equal(board.body.servers[0].name, 'Staging');
  assert.equal(board.body.servers[0].status, 'free');
});

test('a developer cannot add or remove servers', async () => {
  const admin = await createUser('Asha', 'admin');
  const developer = await createUser('Rahul');
  const added = await api.post('/api/servers').set(admin.headers).send({ name: 'Staging' });

  const add = await api.post('/api/servers').set(developer.headers).send({ name: 'QA' });
  const remove = await api.delete(`/api/servers/${added.body.server.id}`).set(developer.headers);
  assert.equal(add.status, 403);
  assert.equal(remove.status, 403);
});

test('two servers cannot share a name, but a removed name can be used again', async () => {
  const admin = await createUser('Asha', 'admin');
  const first = await api.post('/api/servers').set(admin.headers).send({ name: 'Staging' });
  const duplicate = await api.post('/api/servers').set(admin.headers).send({ name: 'staging' });
  assert.equal(duplicate.status, 409);

  const removed = await api.delete(`/api/servers/${first.body.server.id}`).set(admin.headers);
  assert.equal(removed.status, 204);
  const again = await api.post('/api/servers').set(admin.headers).send({ name: 'staging' });
  assert.equal(again.status, 201);
});

test('a server with a booking cannot be removed', async () => {
  const admin = await createUser('Asha', 'admin');
  const serverId = await createServer('Staging');
  await bookNow(admin, serverId);

  const removed = await api.delete(`/api/servers/${serverId}`).set(admin.headers);
  assert.equal(removed.status, 409);
});

// These two put one action exactly in the middle of the other. Requests sent together only cross
// there now and then, so a test with those can pass by luck.
test('nobody gets a booking if the server is removed just before it is saved', async (t) => {
  const admin = await createUser('Asha', 'admin');
  const priya = await createUser('Priya');
  const serverId = await createServer('Staging');
  const create = Booking.create.bind(Booking);
  t.mock.method(Booking, 'create', async (details) => {
    assert.equal((await remove(admin, serverId)).status, 204);
    return create(details);
  }, { times: 1 });

  assert.equal((await book(priya, serverId)).status, 404);
  assert.equal(await Booking.countDocuments(), 0);
});

test('a server stays if someone books it just before it is removed', async (t) => {
  const admin = await createUser('Asha', 'admin');
  const priya = await createUser('Priya');
  const serverId = await createServer('Staging');
  const exists = Booking.exists.bind(Booking);
  t.mock.method(Booking, 'exists', async (filter) => {
    const answer = await exists(filter);
    await bookNow(priya, serverId);
    return answer;
  }, { times: 1 });

  assert.equal((await remove(admin, serverId)).status, 409);
  const { servers } = (await api.get('/api/board').set(admin.headers)).body;
  assert.deepEqual(servers.map(({ name, currentBooking }) => [name, currentBooking.user.name]), [['Staging', 'Priya']]);
  assert.equal((await TestServer.findById(serverId)).unlogged, 0); // nothing changed, so nothing is missing
});

test('the board still works when someone with a booking has been deleted', async () => {
  const priya = await createUser('Priya');
  const rahul = await createUser('Rahul');
  await bookNow(priya, await createServer('Staging'));
  await User.deleteOne({ _id: priya.id });

  const board = await api.get('/api/board').set(rahul.headers);
  assert.equal(board.status, 200);
  assert.equal(board.body.servers[0].status, 'busy');
  assert.equal(board.body.servers[0].currentBooking.user.name, 'Deleted user');
});
