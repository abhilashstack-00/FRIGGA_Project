import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { requireLogin } from '../middleware/auth.js';
import { limitLoginAttempts } from '../middleware/limitLoginAttempts.js';

export const authRoutes = Router();

authRoutes.post('/register', authController.register);
authRoutes.post('/login', limitLoginAttempts, authController.login);
authRoutes.get('/me', requireLogin, authController.me);
authRoutes.patch('/me', requireLogin, authController.updateMe);
