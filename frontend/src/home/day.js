// The example day on the home page. Visitors only see real bookings after they log in.
// Times are counted in half hours from midnight, so 20 is 10:00 am.

// The clock on the door always shows 11:12 am, so the story works at any time of the day.
export const NOW = 22.4;

// Visitors can choose from these half hours: 11:30 am to 4:30 pm.
export const FIRST = 23;
export const COUNT = 10;

// One ring on the door for each server, from the outside to the inside.
export const SERVERS = [
  { name: 'Staging', radius: 2.62 },
  { name: 'QA 1', radius: 2.14 },
  { name: 'Load test', radius: 1.66 },
  { name: 'QA 2', radius: 1.18 },
];

export const BOOKINGS = [
  { server: 0, start: 20, length: 5, who: 'Priya', what: 'Payment page release' },
  { server: 0, start: 30, length: 5, who: 'You', what: 'Login bug fix' },
  { server: 0, start: 42, length: 4, who: 'Priya', what: 'Backup check' },
  { server: 1, start: 24, length: 4, who: 'You', what: 'Search filters' },
  { server: 1, start: 34, length: 7, who: 'Priya', what: 'Cart page tests' },
  { server: 1, start: 8, length: 3, who: 'Priya', what: 'Night tests' },
  { server: 2, start: 21, length: 6, who: 'Priya', what: 'Checkout load run' },
  { server: 2, start: 2, length: 5, who: 'You', what: 'Speed test' },
  { server: 3, start: 36, length: 6, who: 'You', what: 'Demo practice' },
  { server: 3, start: 14, length: 5, who: 'Priya', what: 'Morning checks' },
];

// How many hours the servers were used in each hour of the day, from midnight on, in 28 days.
// The numbers come from the project's demo data.
export const HOURS_USED = [0, 0, 0, 0, 0, 0, 0, 0, 0, 23, 39, 38, 32, 28, 32, 45, 41, 31, 15, 4, 2, 0, 0.5, 1];

/** 20 becomes "10:00 am", with a space that never breaks a line. */
export function timeText(halfHour) {
  const hour = Math.floor(halfHour / 2) % 24;
  const minutes = halfHour % 2 ? '30' : '00';
  return `${hour % 12 || 12}:${minutes}\u00a0${hour < 12 ? 'am' : 'pm'}`;
}

/** 20 becomes "10 am". */
export const hourText = (halfHour) => timeText(halfHour).replace(':00', '');

export const rangeText = ({ start, length }) => `${timeText(start)} to ${timeText(start + length)}`;

/** For example "Priya has Staging from 10:00 am to 12:30 pm". */
export const bookingText = (booking, you = 'You have') =>
  `${booking.who === 'You' ? you : `${booking.who} has`} ${SERVERS[booking.server].name} from ${rangeText(booking)}`;

const covers = ({ start, length }, time) => start <= time && time < start + length;

/** The booking at one moment on one server, or undefined when it is free. */
export const bookingAt = (server, time, bookings = BOOKINGS) =>
  bookings.find((booking) => booking.server === server && covers(booking, time));

/** The bookings that are in the way of a plan. The list is empty when the time is free. */
export const findConflicts = ({ server, start, length }, bookings = BOOKINGS) =>
  bookings.filter((booking) =>
    booking.server === server &&
    booking.start < start + length &&
    start < booking.start + booking.length);

/** The next free time of the same length, first on the same server, then on the others. */
export function nextFree(plan) {
  const last = FIRST + COUNT - plan.length;
  for (let i = 0; i < SERVERS.length; i += 1) {
    const server = (plan.server + i) % SERVERS.length;
    for (let start = i === 0 ? plan.start : FIRST; start <= last; start += 1) {
      const option = { server, start, length: plan.length };
      if (!findConflicts(option).length) return option;
    }
  }
  return undefined;
}

/** Until when a server is busy or free, seen from now: "Priya has it until 12:30 pm". */
export function statusText(server, bookings = BOOKINGS) {
  const now = bookingAt(server, NOW, bookings);
  if (now) return `${now.who === 'You' ? 'You have' : `${now.who} has`} it until ${timeText(now.start + now.length)}`;
  const starts = bookings.filter((booking) => booking.server === server && booking.start > NOW).map(({ start }) => start);
  return starts.length ? `Free until ${timeText(Math.min(...starts))}` : 'Free';
}
