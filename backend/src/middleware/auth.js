import { findUserByToken } from '../services/authService.js';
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
