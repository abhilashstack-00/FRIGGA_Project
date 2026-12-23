import { Router } from 'express';
import * as logController from '../controllers/logController.js';
import { requireLogin } from '../middleware/auth.js';

export const logRoutes = Router();

logRoutes.use(requireLogin);
logRoutes.get('/', logController.list);
logRoutes.get('/check', logController.check);
