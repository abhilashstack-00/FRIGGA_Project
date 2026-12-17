import { randomBytes } from 'node:crypto';

const isProduction = process.env.NODE_ENV === 'production';

// Stop at startup if production is missing a setting, instead of failing later.
if (isProduction) {
  const missing = ['MONGO_URI', 'JWT_SECRET', 'CLIENT_URL'].filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || null,
  // In development a random secret is fine. It only means a restart logs everyone out.
  jwtSecret: process.env.JWT_SECRET || randomBytes(32).toString('hex'),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};
