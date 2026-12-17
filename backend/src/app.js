import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { handleError, notFound } from './middleware/errors.js';
import { authRoutes } from './routes/authRoutes.js';
import { boardRoutes } from './routes/boardRoutes.js';
import { bookingRoutes } from './routes/bookingRoutes.js';
import { serverRoutes } from './routes/serverRoutes.js';

// The app is kept apart from index.js so tests can use it without opening a port.
export const app = express();

app.disable('x-powered-by');
app.use(cors({ origin: env.clientUrl }));
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/board', boardRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/servers', serverRoutes);

app.use(notFound);
app.use(handleError);
