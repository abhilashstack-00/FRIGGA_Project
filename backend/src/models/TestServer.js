import mongoose from 'mongoose';

const testServerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    // Removing a server only hides it, so its old bookings still make sense.
    isActive: { type: Boolean, default: true },
    // How many changes to this server have no entry in the activity log yet, as in Booking.js.
    unlogged: { type: Number, default: 0 },
    // The login guard on the server proves with this key which server it is. Only the hash is
    // stored, and select: false keeps it out of every query unless it is asked for.
    accessKeyHash: { type: String, select: false },
  },
  { timestamps: true }
);

// No two visible servers can share a name. Strength 2 ignores upper and lower case,
// so "Staging" and "staging" count as the same name.
testServerSchema.index(
  { name: 1 },
  {
    unique: true,
    collation: { locale: 'en', strength: 2 },
    partialFilterExpression: { isActive: true },
  }
);

export const TestServer = mongoose.model('TestServer', testServerSchema);
