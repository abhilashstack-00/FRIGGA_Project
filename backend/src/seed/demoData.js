import bcrypt from 'bcryptjs';
import { SLOT_MS } from '../config/bookingRules.js';
import { Booking } from '../models/Booking.js';
import { TestServer } from '../models/TestServer.js';
import { User } from '../models/User.js';
import { record } from '../services/logService.js';
import { slotsBetween, slotStart } from '../utils/slots.js';

// For the in-memory development database only, because anyone can read it here.
export const DEMO_PASSWORD = 'demo-password';

// How busy each server was in the made-up weeks before today, and what for.
const SAMPLE_WORK = {
  Staging: { busy: 0.8, purposes: ['Payment page release check', 'Release check', 'Final release test'] },
  'QA 1': { busy: 0.6, purposes: ['Search filters', 'Login bug fix', 'Profile page'] },
  'QA 2': { busy: 0.3, purposes: ['Search filters', 'Cart page', 'Login bug fix'] },
  'Load test': { busy: 0.2, purposes: ['Checkout load run', 'Search load run'] },
};
// How likely people are to start work in each hour, from 9 am to 6 pm.
const SAMPLE_HOURS = [0.5, 0.9, 1, 0.8, 0.4, 0.8, 1, 0.9, 0.6, 0.3];

function makeBooking(server, user, purpose, start, end) {
  return { server: server._id, user: user._id, purpose, start, end, slots: slotsBetween(start, end), isSample: true };
}

// Weekday bookings for the last 4 weeks, so the usage page and the slot finder have
// something to work with. They only look random: every start gives the same ones.
function sampleHistory(servers, people) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const bookings = [];

  for (let daysAgo = 27; daysAgo >= 1; daysAgo -= 1) {
    const at = (hour) => {
      const time = new Date();
      time.setDate(time.getDate() - daysAgo);
      time.setHours(hour, 0, 0, 0);
      return time;
    };
    if ([0, 6].includes(at(9).getDay())) continue; // Sunday and Saturday

    for (const server of servers) {
      const { busy, purposes } = SAMPLE_WORK[server.name];
      let hour = 9;
      while (hour < 9 + SAMPLE_HOURS.length) {
        if (random() > busy * SAMPLE_HOURS[hour - 9]) {
          hour += 1;
          continue;
        }
        const end = hour + pick([1, 2, 2, 3]);
        const booking = makeBooking(server, pick(people), pick(purposes), at(hour), at(end));
        // Some people finish early and give the last hour back.
        const isReleased = end - hour > 1 && random() < 0.2;
        bookings.push(isReleased ? { ...booking, status: 'released', releasedAt: at(end - 1) } : booking);
        hour = end;
      }
    }
  }
  return bookings;
}

export async function addDemoData({ password = DEMO_PASSWORD } = {}) {
  const passwordHash = await bcrypt.hash(password, 10);
  const [asha, priya, rahul] = await User.create([
    { name: 'Asha Admin', email: 'admin@example.com', role: 'admin', passwordHash },
    { name: 'Priya', email: 'priya@example.com', serverAccount: 'priya', passwordHash },
    { name: 'Rahul', email: 'rahul@example.com', serverAccount: 'rahul', passwordHash },
  ]);
  const servers = await TestServer.create([
    { name: 'Staging', description: 'Final check before a release' },
    { name: 'QA 1', description: 'Feature testing' },
    { name: 'QA 2', description: 'Feature testing' },
    { name: 'Load test', description: 'Large machine for performance runs' },
  ]);
  const [staging, qa, , loadTest] = servers;
  await Booking.insertMany(sampleHistory(servers, [priya, rahul]));

  // Offsets are in slots from the current one, so the board always has something on it.
  const currentSlot = slotStart(new Date()).getTime();
  const today = [
    [staging, priya, 'Payment page release check', -2, 3],
    [staging, rahul, 'Login bug fix', 5, 9],
    [qa, rahul, 'Search filters', 2, 6],
    [loadTest, priya, 'Checkout load run', -1, 5],
  ];

  for (const server of servers) await record('server added', { person: asha.name, server: server.name });
  for (const [server, user, purpose, from, to] of today) {
    const start = new Date(currentSlot + from * SLOT_MS);
    const end = new Date(currentSlot + to * SLOT_MS);
    await Booking.create(makeBooking(server, user, purpose, start, end));
    await record('booked', { person: user.name, server: server.name, start, end, purpose });
  }
}
