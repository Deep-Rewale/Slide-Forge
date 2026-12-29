import mongoose from 'mongoose';

const linkAttemptSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  sessionDigest: { type: String, required: true },
  subject: String,
  email: String,
  verifiedAt: Date,
}, { _id: false });

const googleOAuthAttemptSchema = new mongoose.Schema({
  // Digest of the opaque, host-only browser binding cookie.
  _id: { type: String, required: true },
  stateDigest: { type: String, required: true },
  nonceDigest: String,
  codeVerifier: String,
  intent: { type: String, enum: ['login', 'register', 'link'], required: true },
  returnTo: { type: String, required: true },
  link: linkAttemptSchema,
  status: { type: String, enum: ['pending', 'processing', 'complete', 'link-ready', 'link-confirming'], required: true },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });

googleOAuthAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('GoogleOAuthAttempt', googleOAuthAttemptSchema);
