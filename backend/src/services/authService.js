import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { findInvite } from './inviteService.js';

const DUPLICATE_KEY = 11000;

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    githubUsername: user.githubUsername ?? '',
    serverAccount: user.serverAccount ?? '',
    sshKey: user.sshKey ?? '',
  };
}

export function createToken(user) {
  return jwt.sign({ sub: user.id }, env.jwtSecret, { algorithm: 'HS256', expiresIn: '7d' });
}

const inviteError = () => new ApiError(403, "This invite link doesn't work any more. Ask an admin for a new one.");

export async function register({ name, email, password, inviteToken }) {
  // Before the slow password hash, so strangers can't keep the server busy with sign-ups.
  const invite = await findInvite(inviteToken);
  if (!invite) throw inviteError();
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    // The role is never taken from the request, so nobody can sign up as an admin.
    const user = await User.create({ name, email, passwordHash, invite: invite._id });
    return { token: createToken(user), user: publicUser(user) };
  } catch (error) {
    if (error.code === DUPLICATE_KEY) {
      if (error.keyPattern.invite) throw inviteError();
      throw new ApiError(409, 'An account with this email already exists. Log in instead.');
    }
    throw error;
  }
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordMatches = user && (await bcrypt.compare(password, user.passwordHash));
  if (!passwordMatches) {
    // Same message for both cases, so a failed login doesn't say which part was wrong.
    throw new ApiError(401, 'Email or password is incorrect.');
  }
  return { token: createToken(user), user: publicUser(user) };
}

// Saves the fields that are given. An empty one is removed.
export async function updateAccount(user, { githubUsername, sshKey }) {
  if (githubUsername !== undefined) user.githubUsername = githubUsername || undefined;
  if (sshKey !== undefined) user.sshKey = sshKey || undefined;
  try {
    await user.save();
  } catch (error) {
    if (error.code === DUPLICATE_KEY) {
      throw new ApiError(409, 'Someone else already uses this GitHub username.');
    }
    throw error;
  }
  return publicUser(user);
}

export async function findUserByToken(token) {
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    return await User.findById(payload.sub);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return null;
    throw error;
  }
}
