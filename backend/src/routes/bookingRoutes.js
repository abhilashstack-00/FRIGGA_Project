import { Router } from 'express';
import * as bookingController from '../controllers/bookingController.js';
import { requireLogin } from '../middleware/auth.js';

export const bookingRoutes = Router();

bookingRoutes.use(requireLogin);
bookingRoutes.post('/', bookingController.create);
bookingRoutes.get('/mine', bookingController.listMine);
bookingRoutes.post('/:id/release', bookingController.release);
bookingRoutes.post('/:id/extend', bookingController.extend);
