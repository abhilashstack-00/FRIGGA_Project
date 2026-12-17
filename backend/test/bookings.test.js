import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { MAX_BOOKING_HOURS, SLOT_MS } from '../src/config/bookingRules.js';
import { Booking } from '../src/models/Booking.js';
import { slotStart } from '../src/utils/slots.js';
import { api, clearDatabase, createServer, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

async function createBooking(user, serverId, { start = slotStart(new Date()), duration = 2 * SLOT_MS } = {}) {
  const end = new Date(start.getTime() + duration);
  const response = await api.post('/api/bookings').set(user.headers).send({
    serverId,
    start,
    end,
    purpose: 'Release check',
  });
  assert.equal(response.status, 201);
  return { ...response.body.booking, start, end };
}

test('a booking owner can release an active booking early', async () => {
  const owner = await createUser('Priya');
  const booking = await createBooking(owner, await createServer('Staging'));

  const released = await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers);
  assert.equal(released.status, 204);

  const updated = await Booking.findById(booking.id);
  assert.equal(updated.status, 'released');
  assert.ok(updated.releasedAt);
});

test("an admin can release another user's active booking", async () => {
  const owner = await createUser('Priya');
  const admin = await createUser('Asha', 'admin');
  const booking = await createBooking(owner, await createServer('Staging'));

  const released = await api.post(`/api/bookings/${booking.id}/release`).set(admin.headers);
  assert.equal(released.status, 204);
  assert.equal((await Booking.findById(booking.id)).status, 'released');
});

test('another developer cannot release a booking', async () => {
  const owner = await createUser('Priya');
  const other = await createUser('Rahul');
  const booking = await createBooking(owner, await createServer('Staging'));

  const released = await api.post(`/api/bookings/${booking.id}/release`).set(other.headers);
  assert.equal(released.status, 403);
  assert.match(released.body.message, /only release your own bookings/i);
  assert.equal((await Booking.findById(booking.id)).status, 'active');
});

test('a missing booking cannot be released', async () => {
  const owner = await createUser('Priya');

  const released = await api.post('/api/bookings/000000000000000000000000/release').set(owner.headers);
  assert.equal(released.status, 404);
  assert.match(released.body.message, /booking not found/i);
});

test('a released or ended booking cannot be released again', async () => {
  const owner = await createUser('Priya');
  const booking = await createBooking(owner, await createServer('Staging'));

  assert.equal((await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers)).status, 204);
  const repeated = await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers);
  assert.equal(repeated.status, 409);
  assert.match(repeated.body.message, /already been released or has ended/i);

  const expired = await Booking.findById(booking.id);
  expired.status = 'active';
  expired.releasedAt = null;
  expired.end = new Date(Date.now() - SLOT_MS);
  await expired.save();
  const ended = await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers);
  assert.equal(ended.status, 409);
  assert.match(ended.body.message, /already been released or has ended/i);
  assert.equal((await Booking.findById(booking.id)).status, 'active');
});

test('simultaneous release requests produce one success and one conflict', async () => {
  const owner = await createUser('Priya');
  const booking = await createBooking(owner, await createServer('Staging'));

  const results = await Promise.all([
    api.post(`/api/bookings/${booking.id}/release`).set(owner.headers),
    api.post(`/api/bookings/${booking.id}/release`).set(owner.headers),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [204, 409]);
  assert.equal((await Booking.findById(booking.id)).status, 'released');
});

test('another user can book the same time after a booking is released', async () => {
  const owner = await createUser('Priya');
  const other = await createUser('Rahul');
  const serverId = await createServer('Staging');
  const booking = await createBooking(owner, serverId);

  assert.equal((await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers)).status, 204);
  const replacement = await api.post('/api/bookings').set(other.headers).send({
    serverId,
    start: booking.start,
    end: booking.end,
    purpose: 'Reuse released time',
  });
  assert.equal(replacement.status, 201);
});

test('a booking owner can extend into free time by 30 minutes', async () => {
  const owner = await createUser('Priya');
  const booking = await createBooking(owner, await createServer('Staging'));

  const response = await api.post(`/api/bookings/${booking.id}/extend`).set(owner.headers);
  assert.equal(response.status, 204);

  const updated = await Booking.findById(booking.id);
  assert.equal(updated.end.getTime(), booking.end.getTime() + SLOT_MS);
  assert.equal(updated.slots.length, 3);
  assert.equal(updated.slots[2].getTime(), booking.end.getTime());
});

test('extending into another booking is refused with its owner and time', async () => {
  const owner = await createUser('Priya');
  const other = await createUser('Rahul');
  const serverId = await createServer('Staging');
  const booking = await createBooking(owner, serverId);
  const conflict = await createBooking(other, serverId, { start: booking.end });

  const response = await api.post(`/api/bookings/${booking.id}/extend`).set(owner.headers);
  assert.equal(response.status, 409);
  assert.equal(response.body.details.conflict.user.name, 'Rahul');
  assert.equal(new Date(response.body.details.conflict.start).getTime(), conflict.start.getTime());
  assert.equal(new Date(response.body.details.conflict.end).getTime(), conflict.end.getTime());

  const unchanged = await Booking.findById(booking.id);
  assert.equal(unchanged.end.getTime(), booking.end.getTime());
  assert.equal(unchanged.slots.length, 2);
});

test('a booking cannot be extended past the maximum duration', async () => {
  const owner = await createUser('Priya');
  const booking = await createBooking(owner, await createServer('Staging'), {
    duration: MAX_BOOKING_HOURS * 60 * 60 * 1000,
  });

  const response = await api.post(`/api/bookings/${booking.id}/extend`).set(owner.headers);
  assert.equal(response.status, 400);
  assert.match(response.body.message, /up to 12 hours/i);
  assert.equal((await Booking.findById(booking.id)).end.getTime(), booking.end.getTime());
});

test("another user cannot extend someone else's booking", async () => {
  const owner = await createUser('Priya');
  const other = await createUser('Rahul');
  const booking = await createBooking(owner, await createServer('Staging'));

  const response = await api.post(`/api/bookings/${booking.id}/extend`).set(other.headers);
  assert.equal(response.status, 403);
  assert.match(response.body.message, /only extend your own bookings/i);
  assert.equal((await Booking.findById(booking.id)).end.getTime(), booking.end.getTime());
});

test('a released booking cannot be extended', async () => {
  const owner = await createUser('Priya');
  const booking = await createBooking(owner, await createServer('Staging'));
  assert.equal((await api.post(`/api/bookings/${booking.id}/release`).set(owner.headers)).status, 204);

  const response = await api.post(`/api/bookings/${booking.id}/extend`).set(owner.headers);
  assert.equal(response.status, 409);
  assert.match(response.body.message, /already been released or has ended/i);
});

test('concurrent extension requests grow the booking once per success', async () => {
  const owner = await createUser('Priya');
  const booking = await createBooking(owner, await createServer('Staging'));

  const results = await Promise.all([
    api.post(`/api/bookings/${booking.id}/extend`).set(owner.headers),
    api.post(`/api/bookings/${booking.id}/extend`).set(owner.headers),
  ]);
  const successes = results.filter((result) => result.status === 204).length;
  assert.ok(successes >= 1);
  assert.ok(results.every((result) => result.status === 204 || result.status === 409));

  const updated = await Booking.findById(booking.id);
  assert.equal(updated.end.getTime(), booking.end.getTime() + successes * SLOT_MS);
  assert.equal(updated.slots.length, 2 + successes);
});

test('a partially overlapping booking is refused with the current booking owner', async () => {
  const owner = await createUser('Priya');
  const other = await createUser('Rahul');
  const serverId = await createServer('Staging');
  const existing = await createBooking(owner, serverId);

  const response = await api.post('/api/bookings').set(other.headers).send({
    serverId,
    start: new Date(existing.start.getTime() + SLOT_MS),
    end: new Date(existing.end.getTime() + SLOT_MS),
    purpose: 'Partial overlap',
  });
  assert.equal(response.status, 409);
  assert.equal(response.body.details.conflict.user.name, 'Priya');
});

test('back-to-back bookings are allowed', async () => {
  const firstUser = await createUser('Priya');
  const secondUser = await createUser('Rahul');
  const serverId = await createServer('Staging');
  const first = await createBooking(firstUser, serverId);

  const second = await api.post('/api/bookings').set(secondUser.headers).send({
    serverId,
    start: first.end,
    end: new Date(first.end.getTime() + 2 * SLOT_MS),
    purpose: 'Back to back',
  });
  assert.equal(second.status, 201);
});

test('the same time can be booked on different servers', async () => {
  const firstUser = await createUser('Priya');
  const secondUser = await createUser('Rahul');
  const firstServer = await createServer('Staging');
  const secondServer = await createServer('QA');
  const first = await createBooking(firstUser, firstServer);

  const second = await api.post('/api/bookings').set(secondUser.headers).send({
    serverId: secondServer,
    start: first.start,
    end: first.end,
    purpose: 'Other server',
  });
  assert.equal(second.status, 201);
});

test('20 concurrent bookings sharing one slot create exactly one booking', async () => {
  const users = await Promise.all(
    Array.from({ length: 20 }, (_, index) => createUser(`Developer${index}`))
  );
  const serverId = await createServer('Staging');
  const sharedSlot = new Date(slotStart(new Date()).getTime() + 30 * SLOT_MS);

  const results = await Promise.all(users.map((user, index) => {
    const start = new Date(sharedSlot.getTime() - index * SLOT_MS);
    const end = new Date(sharedSlot.getTime() + (20 - index) * SLOT_MS);
    return api.post('/api/bookings').set(user.headers).send({
      serverId,
      start,
      end,
      purpose: `Concurrent ${index}`,
    });
  }));
  assert.equal(results.filter((result) => result.status === 201).length, 1);
  assert.equal(results.filter((result) => result.status === 409).length, 19);
});
