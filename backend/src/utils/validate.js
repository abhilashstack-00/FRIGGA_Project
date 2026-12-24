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

const SSH_KEY_TYPES = [
  'ssh-ed25519', 'ssh-rsa',
  'ecdsa-sha2-nistp256', 'ecdsa-sha2-nistp384', 'ecdsa-sha2-nistp521',
  'sk-ssh-ed25519@openssh.com', 'sk-ecdsa-sha2-nistp256@openssh.com',
];

// Accepts one public key, as in a .pub file, and drops the comment at its end. The result goes
// into the SSH settings of a server, where a second line would be a second key and words in
// front of the key would be options. So only the type and the key itself are kept.
export function readSshKey(value) {
  // An empty text removes the key, so anything that isn't text must not count as empty.
  if (value === '') return '';
  const text = readText(value, 'SSH key', { max: 4000 });
  if (text.includes('PRIVATE KEY')) {
    throw new ApiError(400, 'That is your private key. Never share it. Paste the one from the file that ends in .pub.');
  }
  const [type, key = ''] = text.split(' ');
  const bytes = Buffer.from(key, 'base64');
  // The key repeats its own type, after 4 bytes that hold the length of that name.
  const isReal = SSH_KEY_TYPES.includes(type) && bytes.toString('latin1', 4, 4 + type.length) === type;
  if (!isReal || bytes.toString('base64') !== key || /[\r\n]/.test(text)) {
    throw new ApiError(400, "That doesn't look like a public SSH key. It is one line and starts with a word like ssh-ed25519.");
  }
  return `${type} ${key}`;
}

export function readId(value, label) {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw new ApiError(400, `${label} is not a valid id.`);
  }
  return value;
}
