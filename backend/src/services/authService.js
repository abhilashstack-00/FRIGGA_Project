import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

const DUPLICATE_KEY = 11000;

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    githubUsername: user.githubUsername ?? '',
  };
}

function createToken(user) {
  return jwt.sign({ sub: user.id }, env.jwtSecret, { algorithm: 'HS256', expiresIn: '7d' });
}

export async function register({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    // The role is never taken from the request, so nobody can sign up as an admin.
    const user = await User.create({ name, email, passwordHash });
    return { token: createToken(user), user: publicUser(user) };
  } catch (error) {
    if (error.code === DUPLICATE_KEY) {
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

// An empty username removes it.
export async function setGithubUsername(user, githubUsername) {
  user.githubUsername = githubUsername || undefined;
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
