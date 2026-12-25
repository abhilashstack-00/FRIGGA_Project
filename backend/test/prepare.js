// Runs before the tests, also those of the website (see "pretest" in package.json). Test files run at the same
// time, so this downloads MongoDB once first instead of letting them all try together.
import { startMemoryDatabase } from '../src/config/memoryDatabase.js';

const database = await startMemoryDatabase();
await database.stop();
