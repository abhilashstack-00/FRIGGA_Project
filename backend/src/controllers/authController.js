import * as authService from '../services/authService.js';
import { ApiError } from '../utils/ApiError.js';
import { readEmail, readText } from '../utils/validate.js';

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
  const { name, email, password } = req.body ?? {};
  const result = await authService.register({
    name: readText(name, 'Name', { min: 2, max: 50 }),
    email: readEmail(email),
    password: readPassword(password),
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
export async function updateMe(req, res) {
  const { githubUsername } = req.body ?? {};
  if (typeof githubUsername !== 'string' || !/^\s*[\w-]{0,39}\s*$/.test(githubUsername)) {
    throw new ApiError(400, "That doesn't look like a GitHub username.");
  }
  res.json({ user: await authService.setGithubUsername(req.user, githubUsername.trim()) });
}

export function me(req, res) {
  res.json({ user: authService.publicUser(req.user) });
}
