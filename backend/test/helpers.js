import mongoose from 'mongoose';
import request from 'supertest';
import { app } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { startMemoryDatabase } from '../src/config/memoryDatabase.js';
import { LogEntry } from '../src/models/LogEntry.js';
import { TestServer } from '../src/models/TestServer.js';
import { User } from '../src/models/User.js';
import { createInvite } from '../src/services/inviteService.js';

export const api = request(app);

let memoryServer;

// Test files run at the same time, so two of them can find the same free port. On Windows both
// databases then start on it, and both files reach the first one. If that happens, start again.
export async function startDatabase() {
  memoryServer = await startMemoryDatabase();
  await connectDatabase(memoryServer.getUri());
  const { pid } = await mongoose.connection.db.admin().serverStatus();
  if (pid !== memoryServer.instanceInfo.instance.mongodProcess.pid) {
    await stopDatabase();
    await startDatabase();
  }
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

// Makes the next log entry fail, as if the database went away for a moment.
export function loseNextEntry(t) {
  t.mock.method(console, 'error', () => {}); // the server prints the error, which is fine here
  t.mock.method(LogEntry, 'create', async () => { throw new Error('The database is gone.'); }, { times: 1 });
}

export async function createServer(name) {
  const server = await TestServer.create({ name });
  return server.id;
}
