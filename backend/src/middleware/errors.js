import { ApiError } from '../utils/ApiError.js';

export function notFound(req, res) {
  res.status(404).json({ message: 'Not found.' });
}

// Express sends every error here. The four parameters are what mark it as an error handler.
export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) {
    return res.status(error.status).json({ message: error.message, details: error.details });
  }
  // Express refuses some requests before our code runs, such as broken JSON, a malformed
  // URL or a body over the size limit. It puts a 4xx status on those errors.
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ message: "The request couldn't be read. Check its format and size." });
  }
  // Anything else is a bug or an outage. Log it, but don't show the details to the user.
  console.error(`${req.method} ${req.originalUrl}`, error);
  return res.status(500).json({ message: 'Something went wrong on the server. Try again.' });
}
