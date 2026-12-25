import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { SLOT_MS } from '../src/config/bookingRules.js';
import { env } from '../src/config/env.js';
import { Booking } from '../src/models/Booking.js';
import { slotOfDay, slotsBetween, slotStart } from '../src/utils/slots.js';
import { api, clearDatabase, createServer, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

const DAY_MS = 24 * 60 * 60 * 1000;
const slotsAgo = (count) => new Date(slotStart(new Date()).getTime() - count * SLOT_MS);

function put(user, server, start, slots, more = {}) {
  const end = new Date(start.getTime() + slots * SLOT_MS);
  return Booking.create({ server, user: user.id, purpose: 'Release check', start, end, slots: slotsBetween(start, end), ...more });
}
const usage = async (user) => (await api.get('/api/reports/usage').set(user.headers)).body;

test('it counts the time servers were really used', async () => {
  const user = await createUser('Priya');
  const [staging, qa] = [await createServer('Staging'), await createServer('QA')];
  const finished = await put(user, staging, slotsAgo(100), 4); // 2 hours
  // Booked for 3 hours and given back after 1, so 2 hours were free again.
  await put(user, qa, slotsAgo(100), 6, { status: 'released', releasedAt: slotsAgo(98) });
  await put(user, qa, slotsAgo(1), 8); // running: the half hour before this one, and this one
  await put(user, staging, slotsAgo(-10), 4); // hasn't started
  await put(user, staging, new Date(slotsAgo(0).getTime() - 29 * DAY_MS), 4); // too long ago

  const { totals, servers, halfHours, hasSampleData } = await usage(user);
  assert.deepEqual(
    [totals.bookings, totals.hours, totals.hoursGivenBack, hasSampleData],
    [3, 4, 2, false]
  );
  assert.deepEqual(servers.map(({ name, hours, bookings }) => [name, hours, bookings]), [['QA', 2, 2], ['Staging', 2, 1]]);
  assert.equal(halfHours.length, 48);
  assert.equal(halfHours.reduce((sum, hours) => sum + hours, 0), 4);
  // Staging and QA were both in use in this half hour, two days ago.
  assert.equal(halfHours[slotOfDay(finished.slots[0])], 1);
});

test('a half hour counts once, even if several bookings share it', async () => {
  const [priya, rahul] = [await createUser('Priya'), await createUser('Rahul')];
  const [staging, qa] = [await createServer('Staging'), await createServer('QA')];
  const start = slotsAgo(10);
  const tenMinutesLater = new Date(start.getTime() + 10 * 60 * 1000);
  // Booked for an hour and given back after 10 minutes, twice. Then Rahul takes the full hour.
  await put(priya, staging, start, 2, { status: 'released', releasedAt: tenMinutesLater });
  await put(priya, staging, start, 2, { status: 'released', releasedAt: tenMinutesLater });
  await put(rahul, staging, start, 2);
  await put(priya, qa, start, 2); // the same time on another server is another hour

  const { totals, servers, halfHours } = await usage(priya);
  assert.deepEqual([totals.bookings, totals.hours, totals.hoursGivenBack], [4, 2, 0.5]);
  assert.deepEqual(servers.map(({ name, hours, bookings }) => [name, hours, bookings]), [['QA', 1, 1], ['Staging', 1, 3]]);
  assert.equal(halfHours[slotOfDay(start)], 1);

  const range = new URLSearchParams({ from: slotsAgo(0).toISOString(), to: slotsAgo(-4).toISOString() });
  const { body } = await api.get(`/api/suggestions?purpose=Release&minutes=30&${range}`).set(priya.headers);
  assert.deepEqual(body.suggestions.map(({ hoursUsed }) => hoursUsed), [1, 1]);
});

test('the same clash counts once, however often someone tries', async () => {
  const priya = await createUser('Priya');
  const rahul = await createUser('Rahul');
  const serverId = await createServer('Staging');
  const start = slotStart(new Date());
  const end = new Date(start.getTime() + 2 * SLOT_MS);
  const book = (user, from = start) =>
    api.post('/api/bookings').set(user.headers).send({ serverId, start: from, end, purpose: 'Release check' });
  const deploy = (person) =>
    api.post('/api/deploy-checks').set({ Authorization: `Bearer ${env.deployKey}` }).send({ server: 'Staging', person });

  assert.equal((await deploy('rahul@example.com')).status, 409); // nobody had it, so this is no clash
  assert.equal((await book(priya)).status, 201);
  assert.equal((await book(priya)).status, 409); // her own booking, so no clash either
  assert.deepEqual((await usage(rahul)).totals.clashes, { bookings: 0, deployments: 0 });

  for (let i = 0; i < 3; i += 1) assert.equal((await book(rahul)).status, 409);
  assert.equal((await deploy('rahul@example.com')).status, 409);
  assert.equal((await deploy('rahul@example.com')).status, 409);
  assert.deepEqual((await usage(rahul)).totals.clashes, { bookings: 1, deployments: 1 });

  // A different time is a new clash.
  assert.equal((await book(rahul, new Date(start.getTime() + SLOT_MS))).status, 409);
  assert.deepEqual((await usage(rahul)).totals.clashes, { bookings: 2, deployments: 1 });
});

test('a removed server stays in the numbers while it has bookings', async () => {
  const admin = await createUser('Asha', 'admin');
  const [used, unused] = [await createServer('Used'), await createServer('Unused')];
  await put(admin, used, slotsAgo(10), 2);
  for (const id of [used, unused]) {
    assert.equal((await api.delete(`/api/servers/${id}`).set(admin.headers)).status, 204);
  }
  const { servers } = await usage(admin);
  assert.deepEqual(servers.map(({ name, isActive, hours }) => [name, isActive, hours]), [['Used', false, 1]]);
});

test('the numbers say when they include sample data, and need a login', async () => {
  const user = await createUser('Priya');
  assert.equal((await usage(user)).totals.bookings, 0);
  await put(user, await createServer('Staging'), slotsAgo(10), 2, { isSample: true });
  assert.equal((await usage(user)).hasSampleData, true);
  assert.equal((await api.get('/api/reports/usage')).status, 401);
});
