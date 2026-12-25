// The limits the API enforces. The form needs the same numbers to offer sensible choices,
// so change them in frontend/src/utils/time.js too.

// Bookings are made of 30-minute slots. Half hours, not full hours, because India
// is 5 hours 30 minutes ahead of UTC: 2:00 pm in Hyderabad is 8:30 in UTC.
export const SLOT_MINUTES = 30;
export const SLOT_MS = SLOT_MINUTES * 60 * 1000;

export const MAX_BOOKING_HOURS = 12;
export const MAX_DAYS_AHEAD = 14;

// How long a deployment takes, if the pipeline doesn't say. The booking has to last that long.
export const DEPLOY_MINUTES = 5;
