import * as authService from '../services/authService.js';
import { ApiError } from '../utils/ApiError.js';
import { readEmail, readSshKey, readText } from '../utils/validate.js';

// Passwords are not trimmed, because a space can be part of one.
function readPassword(value) {
  if (typeof value !== 'string' || value.length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters.');
  }
  // bcrypt ignores everything after 72 bytes, so longer passwords are refused.
  if (Buffer.byteLength(value) > 72) {
    throw new ApiError(400, 'Password is too long.');
  }
  return value;
}

export async function register(req, res) {
  const { name, email, password, inviteToken } = req.body ?? {};
  if (typeof inviteToken !== 'string' || inviteToken === '') {
    throw new ApiError(403, 'You need an invite link to create an account. Ask an admin for one.');
  }
  const result = await authService.register({
    name: readText(name, 'Name', { min: 2, max: 50 }),
    email: readEmail(email),
    password: readPassword(password),
    inviteToken,
  });
  res.status(201).json(result);
}

export async function login(req, res) {
  const { email, password } = req.body ?? {};
  if (typeof password !== 'string' || password === '') {
    throw new ApiError(400, 'Password is required.');
  }
  res.json(await authService.login({ email: readEmail(email), password }));
}

// GitHub allows letters, digits and hyphens. Company accounts can have an underscore.
function readGithubUsername(value) {
  if (typeof value !== 'string' || !/^\s*[\w-]{0,39}\s*$/.test(value)) {
    throw new ApiError(400, "That doesn't look like a GitHub username.");
  }
  return value.trim();
}

export async function updateMe(req, res) {
  const { githubUsername, sshKey } = req.body ?? {};
  if (githubUsername === undefined && sshKey === undefined) {
    throw new ApiError(400, 'There is nothing to save.');
  }
  const user = await authService.updateAccount(req.user, {
    githubUsername: githubUsername === undefined ? undefined : readGithubUsername(githubUsername),
    sshKey: sshKey === undefined ? undefined : readSshKey(sshKey),
  });
  res.json({ user });
}

export function me(req, res) {
  res.json({ user: authService.publicUser(req.user) });
}
