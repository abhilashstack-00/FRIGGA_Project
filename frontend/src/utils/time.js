// The API works in UTC. These helpers turn times into the user's own timezone.

export const SLOT_MINUTES = 30;
export const MAX_BOOKING_HOURS = 12;
export const MAX_DAYS_AHEAD = 14;

const MINUTE_MS = 60 * 1000;
const SLOT_MS = SLOT_MINUTES * MINUTE_MS;
const pad = (number) => String(number).padStart(2, '0');

// A day as "2026-12-17", the format <input type="date"> uses.
export function toDay(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day, count) {
  const date = new Date(`${day}T00:00`);
  date.setDate(date.getDate() + count);
  return toDay(date);
}

export function dayRange(day) {
  return { from: new Date(`${day}T00:00`), to: new Date(`${addDays(day, 1)}T00:00`) };
}

// The API counts usage in the 48 half hours of a UTC day. This adds them up to the 24 hours of
// the user's own day. Midnight in UTC is 5:30 am in Hyderabad, so it counts towards 5 am.
export function toLocalHours(halfHours) {
  const hours = new Array(24).fill(0);
  halfHours.forEach((used, index) => {
    const time = new Date();
    time.setUTCHours(0, index * SLOT_MINUTES, 0, 0);
    hours[time.getHours()] += used;
  });
  return hours;
}

export function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * MINUTE_MS);
}

// Every time a booking can start on this day, leaving out slots that are over.
export function startTimes(day, now) {
  const { from, to } = dayRange(day);
  const times = [];
  for (let time = from.getTime(); time < to.getTime(); time += SLOT_MS) {
    if (time + SLOT_MS > now.getTime()) times.push(new Date(time));
  }
  return times;
}

export function formatTime(value) {
  return new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

// The name of an hour, from 0 to 24: 14 gives "2 pm".
export function formatHour(hour) {
  return new Date(2026, 0, 1, hour).toLocaleTimeString('en-IN', { hour: 'numeric', hour12: true });
}

export function formatDay(value) {
  return new Date(value).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

// Just the time for today, and the day as well for any other day.
export function formatWhen(value, now = new Date()) {
  const date = new Date(value);
  return toDay(date) === toDay(now) ? formatTime(date) : `${formatDay(date)}, ${formatTime(date)}`;
}

export function formatLength(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [];
  if (hours) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (rest) parts.push(`${rest} min`);
  return parts.join(' ');
}
