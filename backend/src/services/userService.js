import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

const DUPLICATE_KEY = 11000;

const formatPerson = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
  serverAccount: user.serverAccount ?? '',
  hasSshKey: Boolean(user.sshKey),
});

export async function listUsers() {
  const users = await User.find().sort({ name: 1 }).lean();
  return users.map(formatPerson);
}

// An empty account name removes it, and with it the person's access to the servers.
export async function setServerAccount({ userId, serverAccount }) {
  const change = serverAccount ? { $set: { serverAccount } } : { $unset: { serverAccount: 1 } };
  try {
    const user = await User.findByIdAndUpdate(userId, change, { returnDocument: 'after' });
    if (!user) throw new ApiError(404, 'This person no longer has an account.');
    return formatPerson(user);
  } catch (error) {
    if (error.code === DUPLICATE_KEY) {
      throw new ApiError(409, `Someone else already uses the account ${serverAccount}.`);
    }
    throw error;
  }
}
