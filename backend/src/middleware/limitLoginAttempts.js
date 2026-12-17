import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';
import { readEmail } from '../utils/validate.js';

// Stops password guessing: after 10 failed logins, an account has to wait 15 minutes.
// It counts per email and not per IP address. Behind a hosting provider's proxy everyone
// can appear to share one address, and a limit on that would lock out the whole team.
export const limitLoginAttempts = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  // The same clean-up as the login itself, so "PRIYA@..." doesn't get its own 10 tries.
  keyGenerator: (req) => readEmail(req.body?.email),
  handler: (req, res, next) =>
    next(new ApiError(429, 'Too many failed logins for this account. Try again in 15 minutes.')),
});
