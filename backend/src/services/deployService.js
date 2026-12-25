import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { Booking } from '../models/Booking.js';
import { TestServer } from '../models/TestServer.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { formatBooking } from './bookingService.js';
import { record } from './logService.js';

const digest = (text) => createHash('sha256').update(text).digest();

// Comparing this way takes the same time for every wrong key, so the time taken doesn't
// tell anyone how close their guess was.
export function isDeployKey(key) {
  return Boolean(env.deployKey) && timingSafeEqual(digest(key), digest(env.deployKey));
}

// Only the person who has the server booked right now may deploy to it.
export async function checkDeployment({ serverName, person }) {
  const server = await TestServer.findOne({ name: serverName, isActive: true })
    .collation({ locale: 'en', strength: 2 }); // the same rule as the unique index: "staging" is "Staging"
  if (!server) throw new ApiError(404, `Envault has no server called ${serverName}.`);

  const user = await User.findOne(person.includes('@') ? { email: person } : { githubUsername: person });
  if (!user) {
    throw new ApiError(404, `Envault doesn't know ${person}. Add your GitHub username on your account page.`);
  }

  const now = new Date();
  const found = await Booking.findOne({ server: server._id, status: 'active', start: { $lte: now }, end: { $gt: now } })
    .populate('user', 'name');
  if (!found) {
    await record('deploy stopped', { person: user.name, server: server.name });
    throw new ApiError(409, `Nobody has ${server.name} booked right now. Book it first, then deploy.`);
  }

  const booking = formatBooking(found);
  const { start, end, purpose } = booking;
  if (booking.user.id !== user.id) {
    await record('deploy stopped', {
      person: user.name, server: server.name, start, end, purpose, otherPerson: booking.user.name,
    });
    throw new ApiError(409, `${booking.user.name} has ${server.name} right now.`, { conflict: booking });
  }
  await record('deploy allowed', { person: user.name, server: server.name, start, end, purpose });
  return booking;
}
