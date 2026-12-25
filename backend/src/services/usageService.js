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

// If a server is released at 2:10 and booked again at 2:15, two bookings share the half hour from
// 2:00. It is still only one half hour, so these count each one once.
const distinct = (slots) => [...new Map(slots.map((slot) => [slot.getTime(), slot])).values()];

// The half hours in which the bookings of one server really kept it busy. A booking that was
// released early counts up to that moment, and one that is still running counts up to now.
const usedSlots = (bookings, now) =>
  distinct(bookings.flatMap(({ slots, releasedAt }) => slots.filter((slot) => slot < (releasedAt ?? now))));

const givenBackSlots = (bookings) =>
  distinct(bookings.flatMap(({ slots, releasedAt }) => slots.filter((slot) => releasedAt && slot >= releasedAt)));

export const usedHours = (bookings, now) => usedSlots(bookings, now).length * SLOT_HOURS;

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

  // The hours used in each half hour of the day, counted in UTC because the API doesn't
  // know where its users are. The browser turns them into local time.
  const halfHours = new Array(SLOTS_PER_DAY).fill(0);
  let hoursGivenBack = 0;

  const bookingsOf = Map.groupBy(bookings, (booking) => String(booking.server));
  const rows = servers.map(({ _id, name, isActive }) => {
    const id = String(_id);
    const own = bookingsOf.get(id) ?? [];
    const used = usedSlots(own, now);
    for (const slot of used) halfHours[slotOfDay(slot)] += SLOT_HOURS;
    hoursGivenBack += givenBackSlots(own).length * SLOT_HOURS;
    return { id, name, isActive, hours: used.length * SLOT_HOURS, bookings: own.length };
  });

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
    servers: rows
      .filter((row) => row.isActive || row.bookings > 0)
      .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name)),
    halfHours,
  };
}
