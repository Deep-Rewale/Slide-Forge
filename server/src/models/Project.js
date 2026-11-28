import mongoose from 'mongoose';
import { PROJECT_STATUSES } from '../config/constants.js';

const projectSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'active',
    },
  },
  { timestamps: true },
);

// Dashboard ordering: most recently updated first, scoped to the owner.
projectSchema.index({ user: 1, updatedAt: -1 });

export default mongoose.model('Project', projectSchema);
