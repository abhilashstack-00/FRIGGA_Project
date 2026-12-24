import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false keeps the hash out of every query unless it is asked for.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['developer', 'admin'], default: 'developer' },
    // Tells the deploy check who started a pipeline on GitHub. Missing until the user adds it.
    githubUsername: { type: String, lowercase: true },
    // For the login guard: the person's account on the test servers, which only an admin sets,
    // and the public half of their SSH key. Both are missing until they are filled in.
    serverAccount: { type: String },
    sshKey: { type: String },
    // The invite this account was made with. The first admin has none.
    invite: { type: mongoose.Schema.Types.ObjectId, ref: 'Invite' },
  },
  { timestamps: true }
);

// Two people can't claim the same GitHub username. People without one are left out.
userSchema.index(
  { githubUsername: 1 },
  { unique: true, partialFilterExpression: { githubUsername: { $type: 'string' } } }
);

// Two people can't share an account on the servers, or the guard couldn't tell them apart.
userSchema.index(
  { serverAccount: 1 },
  { unique: true, partialFilterExpression: { serverAccount: { $type: 'string' } } }
);

// The rule that makes an invite work only once. It holds even when two people use the same
// link at the same moment.
userSchema.index(
  { invite: 1 },
  { unique: true, partialFilterExpression: { invite: { $type: 'objectId' } } }
);

export const User = mongoose.model('User', userSchema);
