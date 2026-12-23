import { Router } from 'express';
import * as deployController from '../controllers/deployController.js';
import { requireDeployKey } from '../middleware/auth.js';

export const deployRoutes = Router();

deployRoutes.post('/', requireDeployKey, deployController.check);
