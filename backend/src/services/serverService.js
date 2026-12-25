import { Booking } from '../models/Booking.js';
import { TestServer } from '../models/TestServer.js';
import { ApiError } from '../utils/ApiError.js';
import { recordChange } from './logService.js';

const DUPLICATE_KEY = 11000;

export async function addServer({ user, name, description }) {
  try {
    const server = await TestServer.create({ name, description, unlogged: 1 });
    await recordChange(server, 'server added', { person: user.name, server: name });
    return { id: server.id, name: server.name, description: server.description };
  } catch (error) {
    if (error.code === DUPLICATE_KEY) {
      throw new ApiError(409, `There is already a server called ${name}.`);
    }
    throw error;
  }
}

export async function findActiveServer(serverId) {
  const server = await TestServer.findOne({ _id: serverId, isActive: true });
  if (!server) throw new ApiError(404, 'This server no longer exists.');
  return server;
}

async function refuseIfBooked(server) {
  if (await Booking.exists({ server: server._id, status: 'active', end: { $gt: new Date() } })) {
    throw new ApiError(409, `${server.name} still has bookings. Remove it once they are over.`);
  }
}

// Someone can book the server just after the first look. So this hides the server and then looks
// again, while createBooking saves the booking and then looks for the server again. Whichever
// comes second notices the other.
export async function removeServer({ user, serverId }) {
  const server = await findActiveServer(serverId);
  await refuseIfBooked(server);

  const hidden = await TestServer.findOneAndUpdate(
    { _id: serverId, isActive: true },
    { isActive: false, $inc: { unlogged: 1 } }
  );
  if (!hidden) throw new ApiError(404, 'This server no longer exists.');
  try {
    await refuseIfBooked(server);
  } catch (error) {
    await TestServer.updateOne({ _id: serverId }, { isActive: true, $inc: { unlogged: -1 } });
    throw error;
  }
  await recordChange(server, 'server removed', { person: user.name, server: server.name });
}
