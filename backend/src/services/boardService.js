import { Booking } from '../models/Booking.js';
import { TestServer } from '../models/TestServer.js';
import { formatBooking } from './bookingService.js';

// Works out one server's status from its bookings, which must be sorted by start time.
// Nothing has to "release" a server when time runs out: once a booking's end has
// passed, it no longer counts as current, so the server is free.
function describeServer(server, bookings, { from, to, now }) {
  const current = bookings.find((booking) => booking.start <= now && booking.end > now) ?? null;
  const next = bookings.find((booking) => booking.start > now) ?? null;
  return {
    id: String(server._id),
    name: server.name,
    description: server.description,
    status: current ? 'busy' : 'free',
    currentBooking: current && formatBooking(current),
    nextBooking: next && formatBooking(next),
    // What the timeline draws for the chosen day.
    bookings: bookings
      .filter((booking) => booking.start < to && booking.end > from)
      .map(formatBooking),
  };
}

export async function getBoard({ from, to, now = new Date() }) {
  const servers = await TestServer.find({ isActive: true }).sort({ name: 1 }).lean();
  const bookings = await Booking.find({
    server: { $in: servers.map((server) => server._id) },
    status: 'active',
    $or: [
      { end: { $gt: now } }, // needed for the current and next booking
      { start: { $lt: to }, end: { $gt: from } }, // needed for the chosen day
    ],
  })
    .sort({ start: 1 })
    .populate('user', 'name')
    .lean();

  return {
    now,
    servers: servers.map((server) => {
      const ownBookings = bookings.filter((booking) => booking.server.equals(server._id));
      return describeServer(server, ownBookings, { from, to, now });
    }),
  };
}
