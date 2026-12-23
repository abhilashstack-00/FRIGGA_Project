import { SLOT_MINUTES } from '../config/bookingRules.js';
import { Booking } from '../models/Booking.js';
import { LogEntry } from '../models/LogEntry.js';
import { TestServer } from '../models/TestServer.js';
import { slotOfDay, SLOTS_PER_DAY } from '../utils/slots.js';

// How far back the usage page and the slot finder look.
export const HISTORY_DAYS = 28;

const SLOT_HOURS = SLOT_MINUTES / 60;
const historyStart = (now) => new Date(now.getTime() - HISTORY_DAYS * 24 * 60 * 60 * 1000);

export function findRecentBookings(now) {
  return Booking.find({ start: { $gte: historyStart(now), $lte: now } }).lean();
}

// The half hours in which a booking really kept the server busy. A booking that was released
// early counts up to that moment, and one that is still running counts up to now.
function usedSlots(booking, now) {
  return booking.slots.filter((slot) => slot < (booking.releasedAt ?? now));
}

export const usedHours = (booking, now) => usedSlots(booking, now).length * SLOT_HOURS;

// A clash is someone trying to use a server while another person had it. Trying again for
// the same time doesn't make it a new clash, so each one is counted once.
async function countClashes(now) {
  const groups = await LogEntry.aggregate([
    {
      $match: {
        action: { $in: ['refused', 'deploy stopped'] },
        at: { $gte: historyStart(now) },
        otherPerson: { $ne: null },
      },
    },
    {
      $group: {
        _id: { action: '$action', person: '$person', server: '$server', start: '$start', otherPerson: '$otherPerson' },
      },
    },
    { $group: { _id: '$_id.action', count: { $sum: 1 } } },
  ]);
  const countOf = (action) => groups.find((group) => group._id === action)?.count ?? 0;
  return { bookings: countOf('refused'), deployments: countOf('deploy stopped') };
}

export async function getUsage(now = new Date()) {
  const [servers, bookings, clashes] = await Promise.all([
    TestServer.find().lean(),
    findRecentBookings(now),
    countClashes(now),
  ]);

  const rows = new Map(
    servers.map(({ _id, name, isActive }) => [String(_id), { id: String(_id), name, isActive, hours: 0, bookings: 0 }])
  );
  // The hours used in each half hour of the day, counted in UTC because the API doesn't
  // know where its users are. The browser turns them into local time.
  const halfHours = new Array(SLOTS_PER_DAY).fill(0);
  let hoursGivenBack = 0;

  for (const booking of bookings) {
    const used = usedSlots(booking, now);
    const row = rows.get(String(booking.server));
    row.bookings += 1;
    row.hours += used.length * SLOT_HOURS;
    for (const slot of used) halfHours[slotOfDay(slot)] += SLOT_HOURS;
    if (booking.releasedAt) hoursGivenBack += (booking.slots.length - used.length) * SLOT_HOURS;
  }

  return {
    days: HISTORY_DAYS,
    hasSampleData: bookings.some((booking) => booking.isSample),
    totals: {
      bookings: bookings.length,
      hours: halfHours.reduce((sum, hours) => sum + hours, 0),
      hoursGivenBack,
      clashes,
    },
    // Removed servers stay in the list while they have bookings, so the hours add up.
    servers: [...rows.values()]
      .filter((row) => row.isActive || row.bookings > 0)
      .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name)),
    halfHours,
  };
}
