import mongoose from 'mongoose';
import { Booking } from '../models/Booking.js';
import { Invite } from '../models/Invite.js';
import { LogEntry } from '../models/LogEntry.js';
import { TestServer } from '../models/TestServer.js';
import { User } from '../models/User.js';

export async function connectDatabase(uri) {
  // If the database is down, fail after 5 seconds. The default makes users wait 30.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  // init() waits until the indexes exist. The unique index on Booking is what stops
  // double bookings, so the app must not accept requests before it is ready.
  await Promise.all([User, Invite, TestServer, Booking, LogEntry].map((model) => model.init()));
}
