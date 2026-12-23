import { checkDeployment } from '../services/deployService.js';
import { readText } from '../utils/validate.js';

export async function check(req, res) {
  const { server, person } = req.body ?? {};
  const booking = await checkDeployment({
    serverName: readText(server, 'Server', { max: 40 }),
    person: readText(person, 'Person', { max: 254 }).toLowerCase(),
  });
  res.json({ booking });
}
