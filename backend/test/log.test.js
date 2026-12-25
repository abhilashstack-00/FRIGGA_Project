import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { SLOT_MS } from '../src/config/bookingRules.js';
import { Booking } from '../src/models/Booking.js';
import { LogEntry } from '../src/models/LogEntry.js';
import { TestServer } from '../src/models/TestServer.js';
import { slotStart } from '../src/utils/slots.js';
import {
  api, clearDatabase, createServer, createUser, loseNextEntry, startDatabase, stopDatabase,
} from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

function book(user, serverId, { from = 0, slots = 2, purpose = 'Release check' } = {}) {
  const start = new Date(slotStart(new Date()).getTime() + from * SLOT_MS);
  const end = new Date(start.getTime() + slots * SLOT_MS);
  return api.post('/api/bookings').set(user.headers).send({ serverId, start, end, purpose });
}

const check = async (user, fingerprint = '') =>
  (await api.get(`/api/log/check${fingerprint && `?fingerprint=${fingerprint}`}`).set(user.headers)).body;

// The check gives an entry 10 seconds to arrive. This moves every change a minute into the past.
const waitAMinute = () =>
  Promise.all([Booking, TestServer].map((model) =>
    model.collection.updateMany({}, { $set: { updatedAt: new Date(Date.now() - 60 * 1000) } })));

// Fills the log with this many bookings, one after another.
async function fillLog(count) {
  const priya = await createUser('Priya');
  for (let i = 0; i < count; i += 1) {
    assert.equal((await book(priya, await createServer(`Server ${i}`))).status, 201);
  }
  return priya;
}

test('every action is logged with who, what and when', async () => {
  const admin = await createUser('Asha', 'admin');
  const priya = await createUser('Priya');
  const rahul = await createUser('Rahul');

  const { server } = (await api.post('/api/servers').set(admin.headers).send({ name: 'Staging' })).body;
  const { booking } = (await book(priya, server.id)).body;
  assert.equal((await book(rahul, server.id, { purpose: 'Login fix' })).status, 409);
  await api.post(`/api/bookings/${booking.id}/extend`).set(priya.headers);
  await api.post(`/api/bookings/${booking.id}/release`).set(admin.headers);
  await api.delete(`/api/servers/${server.id}`).set(admin.headers);

  const { entries } = (await api.get('/api/log').set(rahul.headers)).body;
  assert.deepEqual(
    entries.reverse().map((entry) => [entry.number, entry.person, entry.action, entry.server, entry.otherPerson]),
    [
      [1, 'Asha', 'server added', 'Staging', null],
      [2, 'Priya', 'booked', 'Staging', null],
      [3, 'Rahul', 'refused', 'Staging', 'Priya'],
      [4, 'Priya', 'extended', 'Staging', null],
      [5, 'Asha', 'released', 'Staging', 'Priya'],
      [6, 'Asha', 'server removed', 'Staging', null],
    ]
  );
  assert.equal(entries[2].purpose, 'Login fix');
  assert.equal(new Date(entries[3].end) - new Date(entries[1].end), SLOT_MS);
  await waitAMinute();
  assert.deepEqual(await check(rahul).then(({ isIntact, missing }) => [isIntact, missing]), [true, []]);
});

test('the check names every change whose entry could not be saved', async (t) => {
  const admin = await createUser('Asha', 'admin');
  const post = (path, body) => api.post(path).set(admin.headers).send(body);
  const serverId = await createServer('Staging');
  let booking;
  const changes = [
    ['Staging', async () => {
      const reply = await book(admin, serverId);
      booking = reply.body.booking;
      return reply;
    }],
    ['Staging', () => post(`/api/bookings/${booking.id}/extend`)],
    ['Staging', () => post(`/api/bookings/${booking.id}/release`)],
    ['Staging', () => api.delete(`/api/servers/${serverId}`).set(admin.headers)],
    ['QA', () => post('/api/servers', { name: 'QA' })],
  ];
  for (const [server, change] of changes) {
    loseNextEntry(t);
    assert.ok((await change()).ok); // the change itself still counts
    assert.deepEqual((await check(admin)).missing, []); // its entry could still be on the way
    await waitAMinute();
    const { isIntact, missing } = await check(admin);
    assert.deepEqual([isIntact, missing.map((change) => change.server)], [true, [server]]);
    for (const model of [Booking, TestServer]) await model.updateMany({}, { unlogged: 0 });
  }

  // A lost entry doesn't hold up the ones after it.
  assert.equal((await post('/api/servers', { name: 'Load test' })).status, 201);
  assert.deepEqual(await LogEntry.distinct('server'), ['Load test']);
});

test('a lost entry is reported until the end, with the time of the booking', async (t) => {
  const priya = await createUser('Priya');
  loseNextEntry(t);
  const { booking } = (await book(priya, await createServer('Staging'))).body;
  await api.post(`/api/bookings/${booking.id}/release`).set(priya.headers); // this one is logged
  await waitAMinute();
  assert.deepEqual((await check(priya)).missing, [{ server: 'Staging', start: booking.start, end: booking.end }]);
});

test('20 people booking at the same moment leave a log with no gaps', async () => {
  const people = await Promise.all(Array.from({ length: 20 }, (_, i) => createUser(`Dev${i}`)));
  const serverId = await createServer('Staging');
  const replies = await Promise.all(people.map((person) => book(person, serverId)));

  assert.equal(replies.filter((reply) => reply.status === 201).length, 1);
  assert.deepEqual(await LogEntry.distinct('number'), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(await LogEntry.countDocuments({ action: 'refused' }), 19);
  assert.equal(await Booking.countDocuments({ unlogged: { $ne: 0 } }), 0);
  assert.equal((await check(people[0])).isIntact, true);
});

test('two copies of the API writing at once still leave one unbroken log', async () => {
  const user = await createUser('Priya');
  // Loading the file under another name gives it its own queue, like a second copy of the API.
  const copies = [await import('../src/services/logService.js'), await import('../src/services/logService.js?copy')];
  await Promise.all(
    copies.flatMap(({ record }) =>
      Array.from({ length: 10 }, () => record('server added', { person: 'Asha', server: 'Staging' })))
  );
  assert.deepEqual(await check(user).then(({ isIntact, count }) => [isIntact, count]), [true, 20]);
});

test('the check finds an entry that was edited or removed', async () => {
  const user = await fillLog(5);
  assert.deepEqual(await check(user).then(({ isIntact, count }) => [isIntact, count]), [true, 5]);

  // Straight to the database, the way someone would cheat.
  await LogEntry.collection.updateOne({ number: 3 }, { $set: { person: 'Rahul' } });
  assert.deepEqual(await check(user), { isIntact: false, brokenAt: 3 });

  await LogEntry.collection.updateOne({ number: 3 }, { $set: { person: 'Priya' } });
  assert.equal((await check(user)).isIntact, true);

  await LogEntry.collection.deleteOne({ number: 2 });
  assert.deepEqual(await check(user), { isIntact: false, brokenAt: 2 });
});

test('a saved fingerprint shows that the newest entries were removed', async () => {
  const user = await fillLog(4);
  const { fingerprint } = await check(user);

  await LogEntry.collection.deleteOne({ number: 4 });
  assert.equal((await check(user)).isIntact, true); // the shorter chain still fits together
  assert.equal((await check(user, fingerprint)).isIntact, false);
});

test('a saved fingerprint shows that the whole log was rewritten', async () => {
  const user = await fillLog(3);
  const { fingerprint } = await check(user);

  // Changes entry 1, then works out every hash again so that the chain fits.
  let previousHash = '0'.repeat(64);
  for (const entry of await LogEntry.find().sort({ number: 1 }).lean()) {
    const person = entry.number === 1 ? 'Rahul' : entry.person;
    const { number, at, action, server, start, end, purpose, otherPerson } = entry;
    const hash = createHash('sha256')
      .update(JSON.stringify([number, at, action, person, server, start, end, purpose, otherPerson, previousHash]))
      .digest('hex');
    await LogEntry.collection.updateOne({ number }, { $set: { person, hash, previousHash } });
    previousHash = hash;
  }
  assert.equal((await check(user)).isIntact, true);
  assert.equal((await check(user, fingerprint)).isIntact, false);
});

test('an old fingerprint still counts after new entries are added', async () => {
  const user = await fillLog(2);
  const { fingerprint } = await check(user);
  await book(user, await createServer('Another'));
  assert.equal((await check(user, fingerprint)).isIntact, true);
});

test('the log is shown in pages of 50, and only to people who are logged in', async () => {
  const user = await createUser('Priya');
  const serverId = await createServer('Staging');
  await book(user, serverId);
  for (let i = 0; i < 54; i += 1) await book(user, serverId); // refused, which is logged too

  const first = (await api.get('/api/log').set(user.headers)).body.entries;
  const second = (await api.get(`/api/log?before=${first.at(-1).number}`).set(user.headers)).body.entries;
  assert.deepEqual([first.length, first[0].number, second.length, second.at(-1).number], [50, 55, 5, 1]);

  assert.equal((await api.get('/api/log')).status, 401);
  assert.equal((await api.get('/api/log/check')).status, 401);
  assert.equal((await api.get('/api/log?before=abc').set(user.headers)).status, 400);
  assert.equal((await api.get('/api/log/check?fingerprint=short').set(user.headers)).status, 400);
});
