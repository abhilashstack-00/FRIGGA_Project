import { Router } from 'express';
import * as serverController from '../controllers/serverController.js';
import { requireAdmin, requireLogin } from '../middleware/auth.js';

export const serverRoutes = Router();

serverRoutes.use(requireLogin, requireAdmin);
serverRoutes.post('/', serverController.add);
serverRoutes.post('/:id/access-key', serverController.makeAccessKey);
serverRoutes.delete('/:id', serverController.remove);
