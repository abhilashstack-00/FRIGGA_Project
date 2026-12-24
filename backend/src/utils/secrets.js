import { createHash, randomBytes } from 'node:crypto';

// For secrets that we make ourselves. They are too long to guess, so a fast hash is enough.
// Passwords are different: people choose them, and they need bcrypt.
export const createSecret = () => randomBytes(32).toString('base64url');
export const hashSecret = (secret) => createHash('sha256').update(secret).digest('hex');
