import * as demoService from '../services/demoService.js';

export async function enter(req, res) {
  res.status(201).json(await demoService.enterDemo());
}
