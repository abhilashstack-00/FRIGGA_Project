import { randomInt } from 'node:crypto';
import mongoose from 'mongoose';
import { DEMO_DATABASE } from '../config/database.js';
import { User } from '../models/User.js';
import { addDemoData } from '../seed/demoData.js';
import { createSecret } from '../utils/secrets.js';
import { createToken, publicUser } from './authService.js';

// In the demo data Priya has Staging for at least this long, and the page tells visitors to try it.
const FRESH_MS = 60 * 60 * 1000;

let freshUntil = 0;
let running = null;

async function startOver() {
  // connectDatabase already picks the right one. This is here because a mistake can't be undone.
  if (mongoose.connection.name !== DEMO_DATABASE) {
    throw new Error(`The demo only empties the database "${DEMO_DATABASE}", not "${mongoose.connection.name}".`);
  }
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  // Nobody knows this password. The usual one is public, and one of the accounts is an admin.
  await addDemoData({ password: createSecret() });
  freshUntil = Date.now() + FRESH_MS;
}

// Visitors who arrive together share one reset.
export function resetDemo() {
  running ??= startOver().finally(() => { running = null; });
  return running;
}

// Every visitor gets an account of their own, so nobody can release someone else's booking.
export async function enterDemo() {
  if (running || Date.now() >= freshUntil) await resetDemo();
  const user = await User.create({
    name: `Guest ${randomInt(1000, 10000)}`,
    email: `guest-${createSecret().slice(0, 10)}@example.com`,
    passwordHash: 'none', // not a hash, so no password fits
  });
  return { token: createToken(user), user: publicUser(user) };
}
