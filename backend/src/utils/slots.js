import { SLOT_MS } from '../config/bookingRules.js';

export function isOnSlotBoundary(time) {
  return time.getTime() % SLOT_MS === 0;
}

// The start of the slot that contains this time: 2:10 gives 2:00.
export function slotStart(time) {
  return new Date(Math.floor(time.getTime() / SLOT_MS) * SLOT_MS);
}

// Every slot from start up to, but not including, end.
export function slotsBetween(start, end) {
  const slots = [];
  for (let time = start.getTime(); time < end.getTime(); time += SLOT_MS) {
    slots.push(new Date(time));
  }
  return slots;
}
