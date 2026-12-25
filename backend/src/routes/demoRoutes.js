import { Router } from 'express';
import * as demoController from '../controllers/demoController.js';

export const demoRoutes = Router();

demoRoutes.post('/', demoController.enter);
