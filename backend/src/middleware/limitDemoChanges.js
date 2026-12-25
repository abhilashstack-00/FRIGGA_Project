import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';

// Anyone can come into the demo, so a script could fill its database. One limit for everybody,
// because behind a hosting provider's proxy all visitors can appear to share one address.
export const limitDemoChanges = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  skip: (req) => req.method === 'GET',
  keyGenerator: () => 'everybody',
  handler: (req, res, next) =>
    next(new ApiError(429, 'The demo has too many visitors right now. Try again in 15 minutes.')),
});
