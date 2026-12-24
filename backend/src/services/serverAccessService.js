import { Booking } from '../models/Booking.js';
import { TestServer } from '../models/TestServer.js';
import { createSecret, hashSecret } from '../utils/secrets.js';
import { findActiveServer } from './serverService.js';

// Every server has its own key, so a stolen one says nothing about the other servers.
// Making a new key replaces the old one.
export async function createAccessKey(serverId) {
  const server = await findActiveServer(serverId);
  const accessKey = createSecret();
  server.accessKeyHash = hashSecret(accessKey);
  await server.save();
  return accessKey;
}

export function findServerByAccessKey(accessKey) {
  return TestServer.findOne({ accessKeyHash: hashSecret(accessKey), isActive: true });
}

// The one person who may log in to the server now, or null. Someone without an account on the
// servers or without an SSH key can't log in, even with a booking.
export async function findAllowedLogin(server, now = new Date()) {
  const booking = await Booking.findOne({
    server: server._id,
    status: 'active',
    start: { $lte: now },
    end: { $gt: now },
  }).populate('user', 'serverAccount sshKey');
  const { serverAccount, sshKey } = booking?.user ?? {};
  return serverAccount && sshKey ? { serverAccount, sshKey } : null;
}
