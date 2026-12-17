import bcrypt from 'bcryptjs';
import { SLOT_MS } from '../config/bookingRules.js';
import { Booking } from '../models/Booking.js';
import { TestServer } from '../models/TestServer.js';
import { User } from '../models/User.js';
import { slotsBetween, slotStart } from '../utils/slots.js';

// Demo accounts for the in-memory development database only. All use this password.
const DEMO_PASSWORD = 'demo-password';

export async function addDemoData() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const [, priya, rahul] = await User.create([
    { name: 'Asha Admin', email: 'admin@example.com', role: 'admin', passwordHash },
    { name: 'Priya', email: 'priya@example.com', passwordHash },
    { name: 'Rahul', email: 'rahul@example.com', passwordHash },
  ]);
  const [staging, qa, , loadTest] = await TestServer.create([
    { name: 'Staging', description: 'Final check before a release' },
    { name: 'QA 1', description: 'Feature testing' },
    { name: 'QA 2', description: 'Feature testing' },
    { name: 'Load test', description: 'Large machine for performance runs' },
  ]);

  // Offsets are in slots from the current one, so the board always has something on it.
  const currentSlot = slotStart(new Date()).getTime();
  const booking = (server, user, purpose, from, to) => {
    const start = new Date(currentSlot + from * SLOT_MS);
    const end = new Date(currentSlot + to * SLOT_MS);
    return { server: server._id, user: user._id, purpose, start, end, slots: slotsBetween(start, end) };
  };
  await Booking.create([
    booking(staging, priya, 'Payment page release check', -2, 3),
    booking(staging, rahul, 'Login bug fix', 5, 9),
    booking(qa, rahul, 'Search filters', 2, 6),
    booking(loadTest, priya, 'Checkout load run', -1, 5),
  ]);
}
