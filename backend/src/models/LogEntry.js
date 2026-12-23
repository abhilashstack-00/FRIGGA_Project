import mongoose from 'mongoose';

const logEntrySchema = new mongoose.Schema({
  // 1, 2, 3 and so on. A missing number means an entry was removed.
  number: { type: Number, required: true, unique: true },
  at: { type: Date, required: true },
  action: {
    type: String,
    enum: [
      'booked', 'refused', 'extended', 'released',
      'deploy allowed', 'deploy stopped',
      'server added', 'server removed',
    ],
    required: true,
  },
  // Names are copied in, not looked up later, so an entry always says what it said that day.
  person: { type: String, required: true },
  server: { type: String, required: true },
  start: { type: Date, default: null },
  end: { type: Date, default: null },
  purpose: { type: String, default: null },
  // Someone else who was involved: the person who already had the server when a booking or
  // deployment was refused, or the owner of a booking that an admin changed.
  otherPerson: { type: String, default: null },
  previousHash: { type: String, required: true },
  hash: { type: String, required: true },
});

// Lets the usage page count clashes without reading the whole log.
logEntrySchema.index({ action: 1, at: 1 });

export const LogEntry = mongoose.model('LogEntry', logEntrySchema);
