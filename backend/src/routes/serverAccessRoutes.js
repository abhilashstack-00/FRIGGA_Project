import { Router } from 'express';
import * as serverAccessController from '../controllers/serverAccessController.js';
import { requireServerKey } from '../middleware/auth.js';

export const serverAccessRoutes = Router();

serverAccessRoutes.get('/', requireServerKey, serverAccessController.show);
