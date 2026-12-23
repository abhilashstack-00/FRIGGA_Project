import { MAX_BOOKING_HOURS, MAX_DAYS_AHEAD, SLOT_MS } from '../config/bookingRules.js';
import { Booking } from '../models/Booking.js';
import { TestServer } from '../models/TestServer.js';
import { slotStart } from '../utils/slots.js';
import { scoreOption } from '../utils/topsis.js';
import { findRecentBookings, usedHours } from './usageService.js';

// What the finder looks at, how much each part counts, and what is as good or as bad as it gets.
// The weights add up to 1. They are a choice, not something we measured: starting soon and
// getting a server that suits the work matter most to people. Teams can change them here.
const CRITERIA = [
  { name: 'waitMinutes', weight: 0.35, best: 0, worst: 4 * 60 },
  // People describe the same work differently, so half is already as good as it gets.
  { name: 'fit', weight: 0.35, best: 0.5, worst: 0 },
  // Leaves the popular servers to the people who need them. 160 hours is 4 full working weeks.
  { name: 'hoursUsed', weight: 0.15, best: 0, worst: 160 },
  // Room to add time if the work takes longer.
  { name: 'freeMinutesAfter', weight: 0.15, best: 4 * 60, worst: 0 },
];
const MAX_SUGGESTIONS = 3;

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// Words that say nothing about the kind of work.
const COMMON_WORDS = new Set(['and', 'before', 'for', 'from', 'into', 'new', 'our', 'the', 'this', 'with']);

function wordsOf(text) {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? [];
  return new Set(words.filter((word) => !COMMON_WORDS.has(word)));
}

// How well a server suits the purpose. For each word of the purpose it looks at how many of the
// server's past bookings used that word, and takes the average. The server's name and
// description count as one more booking, so a new server can be a good fit too.
function compareWords(purpose, server, history) {
  const texts = [`${server.name} ${server.description}`, ...history.map((booking) => booking.purpose)].map(wordsOf);
  const shares = [...wordsOf(purpose)].map((word) => ({
    word,
    share: texts.filter((words) => words.has(word)).length / texts.length,
  }));
  return {
    fit: shares.reduce((sum, { share }) => sum + share, 0) / (shares.length || 1),
    matchingWords: shares.filter(({ share }) => share > 0).map(({ word }) => word),
  };
}

// Takes the first free time on each server that starts between "from" and "to", and puts the
// best servers first. A suggestion holds nothing: someone else can still book it before you.
export async function suggestSlots({ purpose, minutes, from, to, now = new Date() }) {
  const lengthMs = minutes * MINUTE_MS;
  const firstStart = Math.max(Math.ceil(from.getTime() / SLOT_MS) * SLOT_MS, slotStart(now).getTime());
  const lastStart = Math.min(to.getTime() - SLOT_MS, now.getTime() + MAX_DAYS_AHEAD * DAY_MS);

  const [servers, recentBookings, upcomingBookings] = await Promise.all([
    TestServer.find({ isActive: true }).lean(),
    findRecentBookings(now),
    Booking.find({
      status: 'active',
      end: { $gt: new Date(firstStart) },
      start: { $lt: new Date(lastStart + 2 * MAX_BOOKING_HOURS * 60 * MINUTE_MS) },
    })
      .sort({ start: 1 })
      .lean(),
  ]);

  return servers
    .flatMap((server) => {
      const isOwn = (booking) => booking.server.equals(server._id);
      const history = recentBookings.filter(isOwn);
      const upcoming = upcomingBookings.filter(isOwn);

      const isTaken = (start) =>
        upcoming.some((booking) => booking.start < start + lengthMs && booking.end > start);
      let start = firstStart;
      while (start <= lastStart && isTaken(start)) start += SLOT_MS;
      if (start > lastStart) return [];

      const end = start + lengthMs;
      const next = upcoming.find((booking) => booking.start >= end);
      const option = {
        server: { id: String(server._id), name: server.name },
        start: new Date(start),
        end: new Date(end),
        waitMinutes: (start - firstStart) / MINUTE_MS,
        ...compareWords(purpose, server, history),
        hoursUsed: history.reduce((sum, booking) => sum + usedHours(booking, now), 0),
        // JSON has no Infinity, so the browser gets null when nothing is booked after it.
        freeMinutesAfter: next ? (next.start - end) / MINUTE_MS : Infinity,
      };
      return [{ ...option, score: scoreOption(option, CRITERIA) }];
    })
    .sort((a, b) => b.score - a.score || a.start - b.start || a.server.name.localeCompare(b.server.name))
    .slice(0, MAX_SUGGESTIONS);
}
