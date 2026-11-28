import bcrypt from 'bcryptjs';
import env from '../config/env.js';

/** Hash a plaintext password with a cost factor from configuration. */
export function hashPassword(plaintext) {
  return bcrypt.hash(plaintext, env.security.bcryptRounds);
}

/** Constant-time-ish comparison of a plaintext password against a hash. */
export function verifyPassword(plaintext, passwordHash) {
  return bcrypt.compare(plaintext, passwordHash);
}
