import * as inviteService from '../services/inviteService.js';
import { readId, readText } from '../utils/validate.js';

export async function list(req, res) {
  res.json({ invites: await inviteService.listOpenInvites() });
}

export async function create(req, res) {
  const name = readText(req.body?.name, 'Name', { min: 2, max: 50 });
  res.status(201).json({ invite: await inviteService.createInvite({ name }) });
}

export async function cancel(req, res) {
  await inviteService.cancelInvite(readId(req.params.id, 'Invite'));
  res.status(204).end();
}
