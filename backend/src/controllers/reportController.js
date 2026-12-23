import { getUsage } from '../services/usageService.js';

export async function usage(req, res) {
  res.json(await getUsage());
}
