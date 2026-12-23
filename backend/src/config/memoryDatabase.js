import { MongoMemoryServer } from 'mongodb-memory-server';

// The demo uses a fixed port, so "npm run demo-tamper" can find its database.
export const DEMO_DATABASE_PORT = 27117;

// A temporary MongoDB for development and tests. Its data is gone when it stops.
// The first start can be slow while the download is scanned, so it gets a minute.
// Without a port it takes any free one, so test files can run at the same time.
export function startMemoryDatabase(port) {
  return MongoMemoryServer.create({ instance: { port, launchTimeout: 60_000 } });
}
