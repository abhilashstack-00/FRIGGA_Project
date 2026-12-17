import { getBoard } from '../services/boardService.js';
import { ApiError } from '../utils/ApiError.js';
import { readTime } from '../utils/validate.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// Without from and to, the board covers the next 24 hours.
export async function show(req, res) {
  const from = req.query.from === undefined ? new Date() : readTime(req.query.from, 'From');
  const to = req.query.to === undefined ? new Date(from.getTime() + DAY_MS) : readTime(req.query.to, 'To');
  if (to <= from || to - from > 7 * DAY_MS) {
    throw new ApiError(400, 'The range must end after it starts and cover at most 7 days.');
  }
  res.json(await getBoard({ from, to }));
}
