// The slot finder on the home page: the project's own formula with example numbers.
// Keep it the same as in backend/src/utils/topsis.js and backend/src/services/suggestionService.js.
import { COUNT, findConflicts, FIRST, SERVERS } from './day.js';
import { limit } from './numbers.js';

// The times are in half hours here.
const CRITERIA = [
  { name: 'wait', weight: 0.35, best: 0, worst: 8 },
  { name: 'fit', weight: 0.35, best: 0.5, worst: 0 },
  { name: 'hoursUsed', weight: 0.15, best: 0, worst: 160 },
  { name: 'freeAfter', weight: 0.15, best: 8, worst: 0 },
];

const LENGTH = 2; // a suggestion is one hour long

// In the order of SERVERS, taken from the project's demo data.
const HOURS_USED = [117.5, 104, 43, 68];

// How well each server suits a kind of work: the part of its bookings that use the same words.
export const WORK = [
  { name: 'Release check', fit: [0.53, 0.08, 0, 0.09] },
  { name: 'Load run', fit: [0, 0, 0.79, 0] },
  { name: 'Bug fix', fit: [0, 0.37, 0, 0.36] },
];

/** 1 is the best option that there can be, and 0 the worst. */
function scoreOption(option) {
  const parts = CRITERIA.map(({ name, weight, best, worst }) => ({
    weight,
    goodness: limit((option[name] - worst) / (best - worst)),
  }));
  const toBest = Math.hypot(...parts.map(({ weight, goodness }) => weight * (1 - goodness)));
  const toWorst = Math.hypot(...parts.map(({ weight, goodness }) => weight * goodness));
  return toWorst / (toBest + toWorst);
}

/** The three best times for a kind of work, the best one first. */
export function findTimes({ fit }, bookings) {
  const options = SERVERS.flatMap((_, server) => {
    const isFree = (start) => !findConflicts({ server, start, length: LENGTH }, bookings).length;
    let start = FIRST;
    while (start <= FIRST + COUNT - LENGTH && !isFree(start)) start += 1;
    if (start > FIRST + COUNT - LENGTH) return [];

    const end = start + LENGTH;
    const later = bookings.filter((booking) => booking.server === server && booking.start >= end);
    const option = {
      wait: start - FIRST,
      fit: fit[server],
      hoursUsed: HOURS_USED[server],
      freeAfter: Math.min(...later.map((booking) => booking.start)) - end,
    };
    return [{ server, start, length: LENGTH, score: Math.round(100 * scoreOption(option)) }];
  });
  return options.sort((a, b) => b.score - a.score).slice(0, 3);
}
