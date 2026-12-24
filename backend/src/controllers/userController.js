import * as userService from '../services/userService.js';
import { ApiError } from '../utils/ApiError.js';
import { readId } from '../utils/validate.js';

export async function list(req, res) {
  res.json({ users: await userService.listUsers() });
}

export async function update(req, res) {
  const { serverAccount } = req.body ?? {};
  // The names Linux allows. The login guard splits its answer on spaces, so none may get in.
  if (typeof serverAccount !== 'string' || !/^([a-z_][a-z0-9_-]{0,31})?$/.test(serverAccount)) {
    throw new ApiError(400, 'A server account has small letters, digits, - and _, starts with a letter, and has at most 32 characters.');
  }
  const user = await userService.setServerAccount({ userId: readId(req.params.id, 'Person'), serverAccount });
  res.json({ user });
}
