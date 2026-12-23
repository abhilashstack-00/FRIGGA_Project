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
  },
  { timestamps: true }
);

// Two people can't claim the same GitHub username. People without one are left out.
userSchema.index(
  { githubUsername: 1 },
  { unique: true, partialFilterExpression: { githubUsername: { $type: 'string' } } }
);

export const User = mongoose.model('User', userSchema);
