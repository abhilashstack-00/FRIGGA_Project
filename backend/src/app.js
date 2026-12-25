import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { handleError, notFound } from './middleware/errors.js';
import { limitDemoChanges } from './middleware/limitDemoChanges.js';
import { authRoutes } from './routes/authRoutes.js';
import { boardRoutes } from './routes/boardRoutes.js';
import { bookingRoutes } from './routes/bookingRoutes.js';
import { demoRoutes } from './routes/demoRoutes.js';
import { deployRoutes } from './routes/deployRoutes.js';
import { inviteRoutes } from './routes/inviteRoutes.js';
import { logRoutes } from './routes/logRoutes.js';
import { reportRoutes } from './routes/reportRoutes.js';
import { serverAccessRoutes } from './routes/serverAccessRoutes.js';
import { serverRoutes } from './routes/serverRoutes.js';
import { suggestionRoutes } from './routes/suggestionRoutes.js';
import { userRoutes } from './routes/userRoutes.js';

// The finished website. This folder only exists after "npm run build" in the frontend.
const website = fileURLToPath(new URL('../../frontend/dist', import.meta.url));

// The app is kept apart from index.js so tests can use it without opening a port.
export const app = express();

app.disable('x-powered-by');
app.use(cors({ origin: env.clientUrl }));
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
if (env.isDemo) {
  app.use('/api', limitDemoChanges);
  app.use('/api/demo', demoRoutes);
}
app.use('/api/auth', authRoutes);
app.use('/api/board', boardRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/deploy-checks', deployRoutes);
app.use('/api/invites', inviteRoutes);
app.use('/api/log', logRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/server-access', serverAccessRoutes);
app.use('/api/servers', serverRoutes);
app.use('/api/suggestions', suggestionRoutes);
app.use('/api/users', userRoutes);
app.use('/api', notFound);

// Online, the backend also serves the website, so both have one address.
// In development Vite does that.
if (existsSync(website)) {
  app.use(express.static(website));
  // React Router picks the page, so every other address gets the same file.
  app.get('/{*page}', (req, res) => res.sendFile('index.html', { root: website }));
}

app.use(notFound);
app.use(handleError);
