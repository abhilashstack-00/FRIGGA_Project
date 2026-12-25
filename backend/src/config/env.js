import { randomBytes } from 'node:crypto';

const isProduction = process.env.NODE_ENV === 'production';

// Stop at startup if production is missing a setting, instead of failing later.
if (isProduction) {
  const missing = ['MONGO_URI', 'JWT_SECRET', 'CLIENT_URL'].filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }
  // Nobody can guess a long key, so wrong ones don't need a limit like the one on logins.
  if (process.env.DEPLOY_KEY && process.env.DEPLOY_KEY.length < 32) {
    throw new Error('DEPLOY_KEY must have at least 32 characters.');
  }
}

export const env = {
  // The public demo: visitors come in without an account, and all data is made up. See demoService.js.
  isDemo: process.env.DEMO_MODE === 'true',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || null,
  // In development a random secret is fine. It only means a restart logs everyone out.
  jwtSecret: process.env.JWT_SECRET || randomBytes(32).toString('hex'),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  // Pipelines send this key with every deploy check. Production has no default, because
  // anyone can read this one. Until a key is set there, every deploy check is refused.
  deployKey: process.env.DEPLOY_KEY || (isProduction ? null : 'demo-deploy-key'),
};
