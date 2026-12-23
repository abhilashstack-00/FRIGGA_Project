import { MAX_BOOKING_HOURS, SLOT_MINUTES } from '../config/bookingRules.js';
import { suggestSlots } from '../services/suggestionService.js';
import { ApiError } from '../utils/ApiError.js';
import { readNumber, readText, readTime } from '../utils/validate.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export async function list(req, res) {
  const from = readTime(req.query.from, 'From');
  const to = readTime(req.query.to, 'To');
  if (to <= from || to - from > 2 * DAY_MS) {
    throw new ApiError(400, 'The range must end after it starts and cover at most 2 days.');
  }
  const minutes = readNumber(req.query.minutes, 'Length', { min: SLOT_MINUTES, max: MAX_BOOKING_HOURS * 60 });
  if (minutes % SLOT_MINUTES !== 0) {
    throw new ApiError(400, `The length must be a multiple of ${SLOT_MINUTES} minutes.`);
  }
  const purpose = readText(req.query.purpose, 'Purpose', { min: 3, max: 120 });
  res.json({ suggestions: await suggestSlots({ purpose, minutes, from, to }) });
}
