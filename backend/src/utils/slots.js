import { SLOT_MS } from '../config/bookingRules.js';

export const SLOTS_PER_DAY = (24 * 60 * 60 * 1000) / SLOT_MS;

export function isOnSlotBoundary(time) {
  return time.getTime() % SLOT_MS === 0;
}

// The start of the slot that contains this time: 2:10 gives 2:00.
export function slotStart(time) {
  return new Date(Math.floor(time.getTime() / SLOT_MS) * SLOT_MS);
}

// Which half hour of the day a slot is, from 0 to 47, counted in UTC.
export function slotOfDay(slot) {
  return (slot.getTime() / SLOT_MS) % SLOTS_PER_DAY;
}

// Every slot from start up to, but not including, end.
export function slotsBetween(start, end) {
  const slots = [];
  for (let time = start.getTime(); time < end.getTime(); time += SLOT_MS) {
    slots.push(new Date(time));
  }
  return slots;
}
