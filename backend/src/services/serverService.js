import { Booking } from '../models/Booking.js';
import { TestServer } from '../models/TestServer.js';
import { ApiError } from '../utils/ApiError.js';
import { record } from './logService.js';

const DUPLICATE_KEY = 11000;

export async function addServer({ user, name, description }) {
  try {
    const server = await TestServer.create({ name, description });
    await record('server added', { person: user.name, server: name });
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

export async function removeServer({ user, serverId }) {
  const server = await findActiveServer(serverId);
  const isBooked = await Booking.exists({
    server: server._id,
    status: 'active',
    end: { $gt: new Date() },
  });
  if (isBooked) {
    throw new ApiError(409, `${server.name} still has bookings. Remove it once they are over.`);
  }
  server.isActive = false;
  await server.save();
  await record('server removed', { person: user.name, server: server.name });
}
