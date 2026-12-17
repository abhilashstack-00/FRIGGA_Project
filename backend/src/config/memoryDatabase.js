import { MongoMemoryServer } from 'mongodb-memory-server';

// A temporary MongoDB for development and tests. Its data is gone when it stops.
// The first start can be slow while the download is scanned, so it gets a minute.
export function startMemoryDatabase() {
  return MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
}
