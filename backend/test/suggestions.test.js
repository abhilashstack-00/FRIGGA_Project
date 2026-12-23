import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { SLOT_MS } from '../src/config/bookingRules.js';
import { Booking } from '../src/models/Booking.js';
import { slotsBetween, slotStart } from '../src/utils/slots.js';
import { scoreOption } from '../src/utils/topsis.js';
import { api, clearDatabase, createServer, createUser, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

const DAY_MS = 24 * 60 * 60 * 1000;
const tomorrow = () => slotStart(new Date(Date.now() + DAY_MS));

// Puts a booking straight into the database, because the API refuses times in the past.
function put(user, server, start, slots, purpose = 'Something else') {
  const end = new Date(start.getTime() + slots * SLOT_MS);
  return Booking.create({ server, user: user.id, purpose, start, end, slots: slotsBetween(start, end) });
}

function suggest(user, { from = tomorrow(), hours = 8, minutes = 60, purpose = 'Login page', ...rest } = {}) {
  const to = new Date(from.getTime() + hours * 2 * SLOT_MS);
  const query = { from: from.toISOString(), to: to.toISOString(), minutes, purpose, ...rest };
  return api.get('/api/suggestions').set(user.headers).query(query);
}

test('TOPSIS gives the scores worked out by hand', () => {
  const criteria = [
    { name: 'wait', weight: 0.5, best: 0, worst: 10 },
    { name: 'fit', weight: 0.5, best: 1, worst: 0 },
  ];
  // A wait of 4 is 0.6 of the way from worst to best, and the fit is 0.8 of the way. So the
  // distance to the worst is half of 1, and the distance to the best half of the root of 0.2.
  const score = scoreOption({ wait: 4, fit: 0.8 }, criteria);
  assert.ok(Math.abs(score - 1 / (1 + Math.sqrt(0.2))) < 1e-12, String(score));
  assert.equal(scoreOption({ wait: 0, fit: 1 }, criteria), 1);
  assert.equal(scoreOption({ wait: 25, fit: 0 }, criteria), 0); // beyond the limit is no worse than the limit
});

test('every suggestion is free, and booking it works', async () => {
  const priya = await createUser('Priya');
  const rahul = await createUser('Rahul');
  const from = tomorrow();
  const later = (slots) => new Date(from.getTime() + slots * SLOT_MS);
  const [a, b] = [await createServer('A'), await createServer('B')];
  // A is taken for the first 2 hours. B has gaps of half an hour and one hour.
  await put(priya, a, from, 4);
  await put(priya, b, later(1), 2);
  await put(priya, b, later(5), 6);

  const { suggestions } = (await suggest(rahul, { from })).body;
  assert.equal(suggestions.length, 2);
  for (const { server, start, end } of suggestions) {
    assert.equal(new Date(end) - new Date(start), 2 * SLOT_MS);
    const reply = await api.post('/api/bookings').set(rahul.headers).send({ serverId: server.id, start, end, purpose: 'Login page' });
    assert.equal(reply.status, 201);
  }
});

test('a server that suits the work wins, even if it is free a little later', async () => {
  const priya = await createUser('Priya');
  const from = tomorrow();
  const ids = { Fast: await createServer('Fast'), Staging: await createServer('Staging') };
  for (let day = 3; day <= 12; day += 1) {
    const start = new Date(from.getTime() - day * DAY_MS);
    await put(priya, ids.Staging, start, 2, 'Payment release check');
    await put(priya, ids.Fast, start, 2, 'Search filters');
  }
  await put(priya, ids.Staging, from, 2); // so Staging is free only after an hour

  const release = (await suggest(priya, { from, purpose: 'Release check' })).body.suggestions;
  assert.equal(release[0].server.name, 'Staging');
  assert.equal(release[0].waitMinutes, 60);
  assert.deepEqual(release[0].matchingWords, ['release', 'check']);
  assert.deepEqual(release[1].matchingWords, []);

  const search = (await suggest(priya, { from, purpose: 'Search filters' })).body.suggestions;
  assert.equal(search[0].server.name, 'Fast');
  assert.equal(search[0].waitMinutes, 0);
});

test('a server that is free now is not put off until later', async () => {
  const user = await createUser('Priya');
  const from = tomorrow();
  const serverId = await createServer('Staging');
  // It is usually busy at this hour, and right after it today. Neither is a reason to wait.
  for (let day = 2; day <= 12; day += 1) await put(user, serverId, new Date(from.getTime() - day * DAY_MS), 2);
  await put(user, serverId, new Date(from.getTime() + 2 * SLOT_MS), 2);

  const [suggestion] = (await suggest(user, { from })).body.suggestions;
  assert.equal(suggestion.waitMinutes, 0);
  assert.equal(suggestion.freeMinutesAfter, 0);
});

test('of two servers that suit the work, the quieter one with room to extend wins', async () => {
  const user = await createUser('Priya');
  const from = tomorrow();
  const [first, second] = [await createServer('A'), await createServer('B')];
  for (let day = 2; day <= 12; day += 1) {
    await put(user, first, new Date(from.getTime() - day * DAY_MS), 8, 'Login page');
  }
  await put(user, second, new Date(from.getTime() - 2 * DAY_MS), 2, 'Login page');
  await put(user, first, new Date(from.getTime() + 2 * SLOT_MS), 2);

  const { suggestions } = (await suggest(user, { from })).body;
  assert.deepEqual(suggestions.map(({ server }) => server.name), ['B', 'A']);
  assert.deepEqual(suggestions.map(({ hoursUsed }) => hoursUsed), [1, 44]);
});

test('without any history it suggests the first free time, in order of name', async () => {
  const user = await createUser('Priya');
  await createServer('B');
  await createServer('A');
  const from = tomorrow();
  const { suggestions } = (await suggest(user, { from })).body;
  assert.deepEqual(suggestions.map(({ server }) => server.name), ['A', 'B']);
  assert.ok(suggestions.every(({ start }) => new Date(start).getTime() === from.getTime()));
});

test('it never suggests a time the booking rules would refuse', async () => {
  const user = await createUser('Priya');
  await createServer('Staging');

  const now = slotStart(new Date());
  const today = (await suggest(user, { from: new Date(now.getTime() - 4 * SLOT_MS) })).body.suggestions;
  assert.ok(new Date(today[0].start) >= now);

  const nearLimit = new Date(now.getTime() + 14 * DAY_MS);
  const atLimit = (await suggest(user, { from: nearLimit })).body.suggestions;
  assert.equal(new Date(atLimit[0].start).getTime(), nearLimit.getTime());
  const tooLate = new Date(now.getTime() + 14 * DAY_MS + 2 * SLOT_MS);
  assert.deepEqual((await suggest(user, { from: tooLate })).body.suggestions, []);
});

test('it suggests nothing when every server is taken', async () => {
  const user = await createUser('Priya');
  const from = tomorrow();
  await put(user, await createServer('Staging'), from, 16);
  const reply = await suggest(user, { from });
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body.suggestions, []);
});

test('strange input is refused', async () => {
  const user = await createUser('Priya');
  await createServer('Staging');
  const statuses = await Promise.all([
    suggest(user, { minutes: 45 }),
    suggest(user, { minutes: 1000 }),
    suggest(user, { minutes: 'abc' }),
    suggest(user, { purpose: 'x' }),
    suggest(user, { hours: -1 }),
    suggest(user, { hours: 200 }),
    suggest(user, { from: tomorrow(), to: 'later' }),
  ].map(async (reply) => (await reply).status));
  assert.deepEqual(statuses, statuses.map(() => 400));
  assert.equal((await api.get('/api/suggestions')).status, 401);
  // Words that mean something special in a search pattern are plain text here.
  assert.equal((await suggest(user, { purpose: '.*+?^${}()|[]\\' })).status, 200);
});
