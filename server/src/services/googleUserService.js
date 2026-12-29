import User from '../models/User.js';
import { normalizeEmail } from './authService.js';
import env from '../config/env.js';

function displayName(name) {
  if (typeof name !== 'string') return 'Google user';
  const normalized = name.replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, ' ')
    .replace(/\s+/gu, ' ').trim().slice(0, 80).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
  return normalized.length >= 2 ? normalized : 'Google user';
}

function avatarUrl(picture) {
  if (typeof picture !== 'string' || picture.length > 2_048) return null;
  try {
    const url = new URL(picture);
    return url.origin === 'https://lh3.googleusercontent.com' && !url.username && !url.password && !url.hash
      ? url.href : null;
  } catch {
    return null;
  }
}

export async function findOrRegisterGoogleUser(identity, intent) {
  const subject = { 'google.sub': identity.sub };
  const current = await User.findOne(subject);
  if (current) return { user: current };
  if (intent !== 'register') return { error: 'not_registered' };
  if (!env.googleOAuth.allowNewUsers) return { error: 'registration_disabled' };

  const email = normalizeEmail(identity.email);
  // A signed hd claim indicates a Google-hosted Workspace identity. For an
  // outside address, Google may only have verified ownership historically.
  const workspace = typeof identity.hd === 'string'
    && /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(identity.hd);
  if (!email.endsWith('@gmail.com') && !workspace) return { error: 'email_not_supported' };

  const now = new Date();
  try {
    const user = await User.create({
      name: displayName(identity.name), email, avatar: avatarUrl(identity.picture),
      google: { sub: identity.sub, linkedAt: now, emailVerifiedAt: now },
    });
    return { user };
  } catch (error) {
    if (error?.code !== 11000) throw error;
    // Another callback for this same subject may have won. An email-only
    // collision can never attach the subject to that account.
    const created = await User.findOne(subject);
    return created ? { user: created } : { error: 'use_existing_sign_in' };
  }
}
