import * as bookingService from '../services/bookingService.js';
import { readId, readText, readTime } from '../utils/validate.js';

export async function create(req, res) {
  const { serverId, start, end, purpose } = req.body ?? {};
  const booking = await bookingService.createBooking({
    user: req.user,
    serverId: readId(serverId, 'Server'),
    start: readTime(start, 'Start time'),
    end: readTime(end, 'End time'),
    purpose: readText(purpose, 'Purpose', { min: 3, max: 120 }),
  });
  res.status(201).json({ booking });
}

export async function listMine(req, res) {
  res.json({ bookings: await bookingService.listUpcomingBookings(req.user) });
}

export async function release(req, res) {
  await bookingService.releaseBooking({
    bookingId: readId(req.params.id, 'Booking'),
    user: req.user,
  });
  res.status(204).end();
}

export async function extend(req, res) {
  await bookingService.extendBooking({
    bookingId: readId(req.params.id, 'Booking'),
    user: req.user,
  });
  res.status(204).end();
}
