import { findUserByToken } from '../services/authService.js';
import { isDeployKey } from '../services/deployService.js';
import { findServerByAccessKey } from '../services/serverAccessService.js';
import { ApiError } from '../utils/ApiError.js';

// Reads the token, loads the user and puts them on req.user.
// Loading the user each time means a role change takes effect straight away.
export async function requireLogin(req, res, next) {
  const [scheme, token] = (req.get('Authorization') || '').split(' ');
  const user = scheme === 'Bearer' && token ? await findUserByToken(token) : null;
  if (!user) throw new ApiError(401, 'Log in to continue.');
  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') throw new ApiError(403, 'Only admins can do this.');
  next();
}

// A pipeline has no account. It sends the deploy key in place of a login token.
export function requireDeployKey(req, res, next) {
  const [scheme, key] = (req.get('Authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !key || !isDeployKey(key)) {
    throw new ApiError(401, 'The deploy key is missing or wrong.');
  }
  next();
}

// The login guard on a test server has no account either. Its key says which server it is.
export async function requireServerKey(req, res, next) {
  const [scheme, key] = (req.get('Authorization') || '').split(' ');
  const testServer = scheme === 'Bearer' && key ? await findServerByAccessKey(key) : null;
  if (!testServer) throw new ApiError(401, 'The server key is missing or wrong.');
  req.testServer = testServer;
  next();
}
