import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import sanitizeUser from '../utils/sanitizeUser.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signPasswordSession } from './googleLinkSession.js';

export function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

/**
 * Create an account and issue a session token.
 * A generic conflict message is used to avoid confirming which emails exist
 * to unauthenticated callers beyond what registration inherently reveals.
 */
export async function register({ name, email, password }) {
  const normalizedEmail = normalizeEmail(email);

  const existing = await User.exists({ email: normalizedEmail });
  if (existing) throw ApiError.conflict('An account with this email already exists. Try signing in instead.');

  const passwordHash = await hashPassword(password);
  const user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash });

  return { user: sanitizeUser(user), token: await signPasswordSession(user) };
}

/**
 * Verify credentials and issue a session token.
 * The same message is returned for unknown emails and wrong passwords so
 * responses cannot be used to enumerate accounts.
 */
export async function login({ email, password }) {
  const user = await User.findOne({ email: normalizeEmail(email) }).select('+passwordHash');
  if (!user?.passwordHash) throw ApiError.unauthorized('Invalid email or password.');

  const matches = await verifyPassword(password, user.passwordHash);
  if (!matches) throw ApiError.unauthorized('Invalid email or password.');

  return { user: sanitizeUser(user), token: await signPasswordSession(user) };
}
