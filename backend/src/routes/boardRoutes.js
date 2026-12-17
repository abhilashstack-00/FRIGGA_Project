import { Router } from 'express';
import * as boardController from '../controllers/boardController.js';
import { requireLogin } from '../middleware/auth.js';

export const boardRoutes = Router();

boardRoutes.get('/', requireLogin, boardController.show);
