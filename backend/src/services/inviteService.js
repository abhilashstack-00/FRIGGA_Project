import { Invite } from '../models/Invite.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { createSecret, hashSecret } from '../utils/secrets.js';

const INVITE_DAYS = 7;

const formatInvite = ({ _id, name, expiresAt }) => ({ id: String(_id), name, expiresAt });

// The token is only sent back here, once. After that nobody can look it up again.
export async function createInvite({ name }) {
  const token = createSecret();
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
  const invite = await Invite.create({ name, tokenHash: hashSecret(token), expiresAt });
  return { ...formatInvite(invite), token };
}

// Invites that still work. The account knows which invite it came from, not the other way round.
export async function listOpenInvites() {
  const invites = await Invite.find({ expiresAt: { $gt: new Date() } }).sort({ expiresAt: 1 }).lean();
  const usedIds = await User.distinct('invite', { invite: { $in: invites.map(({ _id }) => _id) } });
  return invites.filter(({ _id }) => !usedIds.some((id) => id.equals(_id))).map(formatInvite);
}

export async function cancelInvite(inviteId) {
  const invite = await Invite.findByIdAndDelete(inviteId);
  if (!invite) throw new ApiError(404, 'This invite no longer exists.');
}

// MongoDB can take a minute to delete an expired invite, so the time is checked here too.
export function findInvite(token) {
  return Invite.findOne({ tokenHash: hashSecret(token), expiresAt: { $gt: new Date() } });
}
