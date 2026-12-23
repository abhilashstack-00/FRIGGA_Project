import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';

// Checking for a string also blocks query injection, such as sending
// { "email": { "$ne": null } } in place of an email address.
export function readText(value, label, { min = 1, max }) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min) {
    throw new ApiError(400, min === 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`);
  }
  if (text.length > max) {
    throw new ApiError(400, `${label} can be at most ${max} characters.`);
  }
  return text;
}

export function readEmail(value) {
  const email = readText(value, 'Email', { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'Enter a valid email address.');
  }
  return email;
}

// Times must say which timezone they are in, for example 2026-12-18T08:30:00Z.
export function readTime(value, label) {
  const hasTimezone = typeof value === 'string' && /T.*(Z|[+-]\d{2}:\d{2})$/.test(value);
  const time = new Date(hasTimezone ? value : NaN);
  if (Number.isNaN(time.getTime())) {
    throw new ApiError(400, `${label} must be a date and time with a timezone.`);
  }
  return time;
}

// For numbers in the address, which arrive as text.
export function readNumber(value, label, { min, max = Number.MAX_SAFE_INTEGER }) {
  const number = typeof value === 'string' && value !== '' ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new ApiError(400, `${label} is not a valid number.`);
  }
  return number;
}

export function readId(value, label) {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw new ApiError(400, `${label} is not a valid id.`);
  }
  return value;
}
