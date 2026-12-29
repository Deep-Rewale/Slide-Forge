import mongoose from 'mongoose';
import { USER_ROLES } from '../config/constants.js';
import { googleSubjectPattern } from '../validators/authSchemas.js';

const googleIdentitySchema = new mongoose.Schema({
  sub: { type: String, required: true, match: googleSubjectPattern },
  linkedAt: { type: Date, required: true },
  emailVerifiedAt: { type: Date, required: true },
}, { _id: false });

const googleLinkSessionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  passwordDigest: { type: String, required: true },
}, { _id: false });

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
      match: [/^\S+@\S+\.\S+$/, 'Enter a valid email address'],
    },
    // Selected explicitly (`.select('+passwordHash')`) so it never leaks by accident.
    passwordHash: {
      type: String,
      required() {
        return !this.google?.sub || !this.google?.emailVerifiedAt || !this.google?.linkedAt;
      },
      select: false,
    },
    google: { type: googleIdentitySchema, select: false },
    googleLinkSession: { type: googleLinkSessionSchema, select: false },
    avatar: {
      type: String,
      default: null,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'user',
    },
  },
  { timestamps: true },
);

userSchema.index({ 'google.sub': 1 }, {
  name: 'user_google_subject_unique',
  unique: true,
  partialFilterExpression: { 'google.sub': { $type: 'string' } },
});

export default mongoose.model('User', userSchema);
