import { MAX_BOOKING_HOURS, MAX_DAYS_AHEAD, SLOT_MINUTES } from '../config/bookingRules.js';
import { Booking } from '../models/Booking.js';
import { ApiError } from '../utils/ApiError.js';
import { isOnSlotBoundary, slotsBetween, slotStart } from '../utils/slots.js';
import { record, recordChange } from './logService.js';
import { findActiveServer } from './serverService.js';

const HOUR_MS = 60 * 60 * 1000;
const DUPLICATE_KEY = 11000;

// The shape the frontend receives. Expects "user" to be populated. "server" can be either,
// because Mongoose gives a plain id an _id as well.
export function formatBooking(booking) {
  return {
    id: String(booking._id),
    serverId: String(booking.server._id),
    // Populate gives null if the account was deleted from the database. The booking still
    // holds the server, so show it instead of failing the whole board.
    user: booking.user
      ? { id: String(booking.user._id), name: booking.user.name }
      : { id: null, name: 'Deleted user' },
    purpose: booking.purpose,
    start: booking.start,
    end: booking.end,
  };
}

function checkTimes(start, end, now) {
  if (!isOnSlotBoundary(start) || !isOnSlotBoundary(end)) {
    throw new ApiError(400, `Bookings start and end on a ${SLOT_MINUTES}-minute mark, such as 2:00 or 2:30.`);
  }
  if (end <= start) {
    throw new ApiError(400, 'The end time must be after the start time.');
  }
  if (end - start > MAX_BOOKING_HOURS * HOUR_MS) {
    throw new ApiError(400, `A booking can last up to ${MAX_BOOKING_HOURS} hours.`);
  }
  // At 2:10 you can still book from 2:00, so a free server can be used right away.
  if (start < slotStart(now)) {
    throw new ApiError(400, 'The start time has already passed.');
  }
  if (start - now > MAX_DAYS_AHEAD * 24 * HOUR_MS) {
    throw new ApiError(400, `You can book up to ${MAX_DAYS_AHEAD} days ahead.`);
  }
}

export async function createBooking({ user, serverId, start, end, purpose }) {
  checkTimes(start, end, new Date());
  const server = await findActiveServer(serverId);
  const slots = slotsBetween(start, end);

  try {
    // There is no "is it free?" check before this line on purpose. Two requests could
    // both pass such a check and then both save. The unique index decides instead.
    const booking = await Booking.create({
      server: server._id, user: user._id, purpose, start, end, slots, unlogged: 1,
    });
    try {
      await findActiveServer(serverId); // an admin may have just removed it, see removeServer
    } catch (error) {
      await booking.deleteOne();
      throw error;
    }
    await booking.populate('user', 'name');
    await recordChange(booking, 'booked', { person: user.name, server: server.name, start, end, purpose });
    return formatBooking(booking);
  } catch (error) {
    if (error.code === DUPLICATE_KEY) {
      throw await slotTakenError({ user, server, start, end, purpose, slots });
    }
    throw error;
  }
}

// Looks up who has the server, so the message and the log can say so.
async function slotTakenError({ user, server, start, end, purpose, slots }) {
  const conflict = await Booking.findOne({
    server: server._id,
    status: 'active',
    slots: { $in: slots },
  })
    .sort({ start: 1 })
    .populate('user', 'name');
  const details = conflict ? { conflict: formatBooking(conflict) } : undefined;

  await record('refused', {
    person: user.name, server: server.name, start, end, purpose,
    otherPerson: details ? otherThan(user, details.conflict.user) : null,
  });
  return new ApiError(409, `${server.name} is already booked for part of that time.`, details);
}

// The log names a second person only if someone else was involved.
const otherThan = (user, person) => (person.id === user.id ? null : person.name);

function recordBookingChange(action, booking, user) {
  const { user: owner, start, end, purpose } = formatBooking(booking);
  return recordChange(booking, action, {
    person: user.name, server: booking.server.name, start, end, purpose,
    otherPerson: otherThan(user, owner),
  });
}

// The user's bookings that are running now or still to come.
export async function listUpcomingBookings(user) {
  const bookings = await Booking.find({ user: user._id, status: 'active', end: { $gt: new Date() } })
    .sort({ start: 1 })
    .populate('user', 'name')
    .populate('server', 'name');
  return bookings.map((booking) => ({ ...formatBooking(booking), serverName: booking.server.name }));
}

export async function releaseBooking({ bookingId, user }) {
  const now = new Date();
  const filter = {
    _id: bookingId,
    status: 'active',
    end: { $gt: now },
  };
  if (user.role !== 'admin') filter.user = user._id;

  const booking = await Booking.findOneAndUpdate(
    filter,
    { $set: { status: 'released', releasedAt: now }, $inc: { unlogged: 1 } },
    { returnDocument: 'after' }
  )
    .populate('user', 'name')
    .populate('server', 'name');
  if (!booking) {
    const existingBooking = await Booking.findById(bookingId);
    if (!existingBooking) throw new ApiError(404, 'Booking not found.');
    if (user.role !== 'admin' && !existingBooking.user.equals(user._id)) {
      throw new ApiError(403, 'You can only release your own bookings.');
    }
    throw new ApiError(409, 'This booking has already been released or has ended.');
  }
  await recordBookingChange('released', booking, user);
}

export async function extendBooking({ bookingId, user }) {
  const booking = await Booking.findById(bookingId).populate('server');
  if (!booking) throw new ApiError(404, 'Booking not found.');
  if (user.role !== 'admin' && !booking.user.equals(user._id)) {
    throw new ApiError(403, 'You can only extend your own bookings.');
  }

  const now = new Date();
  if (booking.status !== 'active' || booking.end <= now) {
    throw new ApiError(409, 'This booking has already been released or has ended.');
  }

  const nextEnd = new Date(booking.end.getTime() + SLOT_MINUTES * 60 * 1000);
  if (nextEnd - booking.start > MAX_BOOKING_HOURS * HOUR_MS) {
    throw new ApiError(400, `A booking can last up to ${MAX_BOOKING_HOURS} hours.`);
  }

  const nextSlot = booking.end;
  try {
    const updated = await Booking.findOneAndUpdate(
      { _id: bookingId, status: 'active', end: booking.end },
      { $set: { end: nextEnd }, $push: { slots: nextSlot }, $inc: { unlogged: 1 } },
      { returnDocument: 'after' }
    )
      .populate('user', 'name')
      .populate('server', 'name');
    if (!updated) throw new ApiError(409, 'This booking changed while you were extending it. Please try again.');
    await recordBookingChange('extended', updated, user);
  } catch (error) {
    if (error.code === DUPLICATE_KEY) {
      throw await slotTakenError({
        user, server: booking.server, start: nextSlot, end: nextEnd, purpose: booking.purpose, slots: [nextSlot],
      });
    }
    throw error;
  }
}
