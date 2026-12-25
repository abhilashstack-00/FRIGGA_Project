import { app } from './app.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { resetDemo } from './services/demoService.js';

async function start() {
  if (env.mongoUri) {
    await connectDatabase(env.mongoUri);
    console.log('Connected to MongoDB.');
  } else {
    // Only reachable in development: env.js refuses to start production without MONGO_URI.
    const { DEMO_DATABASE_PORT, startMemoryDatabase } = await import('./config/memoryDatabase.js');
    const { addDemoData } = await import('./seed/demoData.js');
    const memoryServer = await startMemoryDatabase(DEMO_DATABASE_PORT);
    await connectDatabase(memoryServer.getUri('envault'));
    await addDemoData();
    console.log('No MONGO_URI set: using an in-memory MongoDB with demo data.');
  }
  if (env.isDemo) {
    await resetDemo();
    console.log('Demo mode: visitors come in without an account.');
  }
  app.listen(env.port, (error) => {
    if (error) throw error;
    console.log(`API running on http://localhost:${env.port}`);
  });
}

start().catch((error) => {
  console.error('The server could not start:', error.message);
  process.exit(1);
});
