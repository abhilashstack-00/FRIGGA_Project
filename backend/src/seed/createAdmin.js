// Creates the first admin in a real database: npm run create-admin
// Reads ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD from the environment.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

if (!env.mongoUri || !ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Set MONGO_URI, ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in .env first.');
  process.exit(1);
}
if (ADMIN_PASSWORD.length < 8) {
  console.error('ADMIN_PASSWORD must be at least 8 characters.');
  process.exit(1);
}

await connectDatabase(env.mongoUri);
const email = ADMIN_EMAIL.trim().toLowerCase();
if (await User.exists({ email })) {
  console.error('An account with this email already exists, so nothing was changed.');
  process.exitCode = 1;
} else {
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await User.create({ name: ADMIN_NAME, email, passwordHash, role: 'admin' });
  console.log('Admin created.');
}
await mongoose.disconnect();
