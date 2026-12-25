// Shows that the activity log can't be changed in secret: npm run demo-tamper
// It goes straight to the demo database, past the API, and swaps the name on an old entry.
// "Check the log" on the Activity page then finds it. Run it again to put the name back.
// The backend must be running with demo data. This never touches the database in MONGO_URI.
import mongoose from 'mongoose';
import { DEMO_DATABASE_PORT } from '../config/memoryDatabase.js';
import { LogEntry } from '../models/LogEntry.js';

const SWAPPED = { Priya: 'Rahul', Rahul: 'Priya' };

try {
  await mongoose.connect(`mongodb://127.0.0.1:${DEMO_DATABASE_PORT}/envault`, {
    autoIndex: false,
    serverSelectionTimeoutMS: 3000,
  });
} catch {
  console.error('The demo database was not found. Stop the backend, wait 5 seconds and start it again, without a MONGO_URI.');
  process.exit(1);
}

const entry = await LogEntry.findOne({ action: 'booked' }).sort({ number: 1 });
const person = SWAPPED[entry.person];
await LogEntry.updateOne({ _id: entry._id }, { $set: { person } });
console.log(`Entry ${entry.number} said that ${entry.person} booked ${entry.server}. Now it says ${person}.`);
await mongoose.disconnect();
