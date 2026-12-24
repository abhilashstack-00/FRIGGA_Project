import { Router } from 'express';
import * as userController from '../controllers/userController.js';
import { requireAdmin, requireLogin } from '../middleware/auth.js';

export const userRoutes = Router();

userRoutes.use(requireLogin, requireAdmin);
userRoutes.get('/', userController.list);
userRoutes.patch('/:id', userController.update);
