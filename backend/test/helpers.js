import mongoose from 'mongoose';
import request from 'supertest';
import { app } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { startMemoryDatabase } from '../src/config/memoryDatabase.js';
import { TestServer } from '../src/models/TestServer.js';
import { User } from '../src/models/User.js';
import { createInvite } from '../src/services/inviteService.js';

export const api = request(app);

let memoryServer;

export async function startDatabase() {
  memoryServer = await startMemoryDatabase();
  await connectDatabase(memoryServer.getUri());
}

export async function stopDatabase() {
  await mongoose.disconnect();
  await memoryServer.stop();
}

// Empties every collection but keeps the indexes.
export async function clearDatabase() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

export async function createInviteToken() {
  return (await createInvite({ name: 'New person' })).token;
}

// Signs a user up through the API and returns the header their requests need.
export async function createUser(name, role = 'developer') {
  const email = `${name.toLowerCase()}@example.com`;
  const response = await api
    .post('/api/auth/register')
    .send({ name, email, password: 'test-password', inviteToken: await createInviteToken() });
  if (role !== 'developer') await User.updateOne({ email }, { role });
  return { id: response.body.user.id, headers: { Authorization: `Bearer ${response.body.token}` } };
}

export async function createServer(name) {
  const server = await TestServer.create({ name });
  return server.id;
}
