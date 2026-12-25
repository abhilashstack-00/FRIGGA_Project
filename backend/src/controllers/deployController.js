import { DEPLOY_MINUTES, MAX_BOOKING_HOURS } from '../config/bookingRules.js';
import { checkDeployment } from '../services/deployService.js';
import { readNumber, readText } from '../utils/validate.js';

export async function check(req, res) {
  const { server, person, minutes = DEPLOY_MINUTES } = req.body ?? {};
  const booking = await checkDeployment({
    serverName: readText(server, 'Server', { max: 40 }),
    person: readText(person, 'Person', { max: 254 }).toLowerCase(),
    minutes: readNumber(String(minutes), 'Minutes', { min: 1, max: MAX_BOOKING_HOURS * 60 }),
  });
  res.json({ booking });
}
