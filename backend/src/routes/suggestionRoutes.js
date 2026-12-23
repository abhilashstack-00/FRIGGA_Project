import { Router } from 'express';
import * as suggestionController from '../controllers/suggestionController.js';
import { requireLogin } from '../middleware/auth.js';

export const suggestionRoutes = Router();

suggestionRoutes.get('/', requireLogin, suggestionController.list);
