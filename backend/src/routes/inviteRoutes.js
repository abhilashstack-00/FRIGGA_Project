import { Router } from 'express';
import * as inviteController from '../controllers/inviteController.js';
import { requireAdmin, requireLogin } from '../middleware/auth.js';

export const inviteRoutes = Router();

inviteRoutes.use(requireLogin, requireAdmin);
inviteRoutes.get('/', inviteController.list);
inviteRoutes.post('/', inviteController.create);
inviteRoutes.delete('/:id', inviteController.cancel);
