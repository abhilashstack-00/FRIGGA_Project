import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { SLOT_MS } from '../src/config/bookingRules.js';
import { Booking } from '../src/models/Booking.js';
import { User } from '../src/models/User.js';
import { slotStart } from '../src/utils/slots.js';
import { api, clearDatabase, createServer, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

async function bookNow(user, serverId) {
  const start = slotStart(new Date());
  const end = new Date(start.getTime() + 2 * SLOT_MS);
  const response = await api.post('/api/bookings').set(user.headers).send({ serverId, start, end, purpose: 'Release check' });
  assert.equal(response.status, 201);
}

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

test('a booking owner can release an active booking early', async () => {
  const owner = await createUser('Priya');
  const serverId = await createServer('Staging');
  await bookNow(owner, serverId);
  const booking = await Booking.findOne({ user: owner.id });

  const released = await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers);
  assert.equal(released.status, 204);

  const updated = await Booking.findById(booking.id);
  assert.equal(updated.status, 'released');
  assert.ok(updated.releasedAt);
});

test("an admin can release another user's active booking", async () => {
  const owner = await createUser('Priya');
  const admin = await createUser('Asha', 'admin');
  await bookNow(owner, await createServer('Staging'));
  const booking = await Booking.findOne({ user: owner.id });

  const released = await api.post(`/api/bookings/${booking.id}/release`).set(admin.headers);
  assert.equal(released.status, 204);
  assert.equal((await Booking.findById(booking.id)).status, 'released');
});

test('another developer cannot release a booking', async () => {
  const owner = await createUser('Priya');
  const other = await createUser('Rahul');
  await bookNow(owner, await createServer('Staging'));
  const booking = await Booking.findOne({ user: owner.id });

  const released = await api.post(`/api/bookings/${booking.id}/release`).set(other.headers);
  assert.equal(released.status, 404);
  assert.equal((await Booking.findById(booking.id)).status, 'active');
});

test('a booking cannot be released twice or after it ends', async () => {
  const owner = await createUser('Priya');
  await bookNow(owner, await createServer('Staging'));
  const booking = await Booking.findOne({ user: owner.id });

  assert.equal((await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers)).status, 204);
  assert.equal((await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers)).status, 404);

  const expired = await Booking.findById(booking.id);
  expired.status = 'active';
  expired.releasedAt = null;
  expired.end = new Date(Date.now() - SLOT_MS);
  await expired.save();
  assert.equal((await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers)).status, 404);
  assert.equal((await Booking.findById(booking.id)).status, 'active');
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
