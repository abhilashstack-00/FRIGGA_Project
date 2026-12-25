import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    server: { type: mongoose.Schema.Types.ObjectId, ref: 'TestServer', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, required: true, trim: true },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    // The start time of every 30-minute slot this booking covers.
    // 2:00 to 3:30 is stored as [2:00, 2:30, 3:00].
    slots: { type: [Date], required: true },
    // "released" means the server was given back before the booking ended.
    status: { type: String, enum: ['active', 'released'], default: 'active' },
    releasedAt: { type: Date, default: null },
    // How many changes to this booking have no entry in the activity log yet. It goes up in the
    // same step as the change and down once the entry is saved, so a lost entry leaves a trace.
    unlogged: { type: Number, default: 0 },
    // Only on the made-up bookings of the demo, so the usage page can say that they are.
    isSample: { type: Boolean },
  },
  { timestamps: true }
);

// The rule that stops double bookings. MongoDB makes one index entry per slot, and
// refuses to save a booking if another active booking for the same server already
// has one of those slots. It holds even when two requests arrive together.
bookingSchema.index(
  { server: 1, slots: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

// Makes the live board's query fast.
bookingSchema.index({ status: 1, end: 1 });

// Finds the last 28 days for the usage page and the slot finder.
bookingSchema.index({ start: 1 });

export const Booking = mongoose.model('Booking', bookingSchema);
