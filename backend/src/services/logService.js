import { createHash } from 'node:crypto';
import { LogEntry } from '../models/LogEntry.js';

const DUPLICATE_KEY = 11000;
const PAGE_SIZE = 50;
const NOTHING_BEFORE = '0'.repeat(64); // what the first entry stores as its previous hash

// The hash covers the entry and the hash of the entry before it. That links them like a
// chain: if an old entry is edited, its hash no longer fits and the check finds it.
function hashOf(entry) {
  const { number, at, action, person, server, start, end, purpose, otherPerson, previousHash } = entry;
  return createHash('sha256')
    .update(JSON.stringify([number, at, action, person, server, start, end, purpose, otherPerson, previousHash]))
    .digest('hex');
}

// The first 16 characters are enough to recognise an entry, and short enough to write down.
const fingerprintOf = (entry) => entry.hash.slice(0, 16);

async function append(details) {
  const last = await LogEntry.findOne().sort({ number: -1 }).lean();
  const entry = {
    ...details,
    number: (last?.number ?? 0) + 1,
    at: new Date(),
    previousHash: last?.hash ?? NOTHING_BEFORE,
  };
  try {
    await LogEntry.create({ ...entry, hash: hashOf(entry) });
  } catch (error) {
    // A second copy of the API, such as during a deployment, took this number first.
    if (error.code === DUPLICATE_KEY) return append(details);
    throw error;
  }
}

// Entries are written one after another, because each needs the hash of the one before.
let lastWrite = Promise.resolve();

export function record(action, details) {
  lastWrite = lastWrite
    .then(() => append({ action, ...details }))
    // The booking is already saved by now, so a problem here must not turn it into an error.
    .catch((error) => console.error(`Could not log "${action}"`, error));
  return lastWrite;
}

export async function listEntries({ before }) {
  const entries = await LogEntry.find(before ? { number: { $lt: before } } : {})
    .sort({ number: -1 })
    .limit(PAGE_SIZE)
    .lean();
  return entries.map(({ _id, __v, hash, previousHash, ...entry }) => ({
    ...entry,
    fingerprint: fingerprintOf({ hash }),
  }));
}

// Works out every hash again, from the first entry to the newest.
// Someone who can edit the database could also redo all the hashes, or remove the newest
// entries. Neither can bring back a fingerprint that was written down before.
export async function checkLog({ savedFingerprint }) {
  let count = 0;
  let newest = null;
  let foundSaved = false;

  for await (const entry of LogEntry.find().sort({ number: 1 }).lean().cursor()) {
    count += 1;
    const previousHash = newest?.hash ?? NOTHING_BEFORE;
    if (entry.number !== count || entry.previousHash !== previousHash || entry.hash !== hashOf(entry)) {
      return { isIntact: false, brokenAt: count };
    }
    if (fingerprintOf(entry) === savedFingerprint) foundSaved = true;
    newest = entry;
  }

  return {
    isIntact: !savedFingerprint || foundSaved,
    count,
    fingerprint: newest && fingerprintOf(newest),
  };
}
