import { createAccessKey } from '../services/serverAccessService.js';
import * as serverService from '../services/serverService.js';
import { readId, readText } from '../utils/validate.js';

export async function add(req, res) {
  const { name, description } = req.body ?? {};
  const server = await serverService.addServer({
    user: req.user,
    name: readText(name, 'Server name', { min: 2, max: 40 }),
    description: readText(description ?? '', 'Description', { min: 0, max: 120 }),
  });
  res.status(201).json({ server });
}

export async function makeAccessKey(req, res) {
  res.status(201).json({ accessKey: await createAccessKey(readId(req.params.id, 'Server')) });
}

export async function remove(req, res) {
  await serverService.removeServer({ user: req.user, serverId: readId(req.params.id, 'Server') });
  res.status(204).end();
}
