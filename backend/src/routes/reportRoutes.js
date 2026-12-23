import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';
import { requireLogin } from '../middleware/auth.js';

export const reportRoutes = Router();

reportRoutes.get('/usage', requireLogin, reportController.usage);
