import mongoose from 'mongoose';

const inviteSchema = new mongoose.Schema({
  // Who the admin made it for, so they can tell the open invites apart.
  name: { type: String, required: true, trim: true },
  // Only the hash is stored. Someone who reads the database can't use the open invites.
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
});

// MongoDB deletes invites by itself once they have expired.
inviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Invite = mongoose.model('Invite', inviteSchema);
