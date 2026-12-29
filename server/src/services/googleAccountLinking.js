import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { verifyPassword } from '../utils/password.js';
import { normalizeEmail } from './authService.js';
import { prepareGoogleLinkConfirmation } from './googleOAuthAttempts.js';
import { readGoogleLinkAccount } from './googleLinkSession.js';

export const linkStateError = (status) => status === 'linked' ? 'already_linked' : 'sign_in_required';

export async function prepareVerifiedGoogleLink(attempt, session, identity) {
  const account = await readGoogleLinkAccount(session.userId, session);
  if (account.status !== 'eligible') return { error: linkStateError(account.status) };
  const email = normalizeEmail(identity.email);
  if (email !== account.user.email) return { error: 'email_mismatch' };
  if (await User.exists({ 'google.sub': identity.sub })) return { error: 'link_conflict' };
  const prepared = await prepareGoogleLinkConfirmation(attempt, { sub: identity.sub, email }, session);
  return prepared ? { pending: true } : { error: 'invalid' };
}

export async function linkGoogleAccount(user, session, confirmation, password) {
  const { subject, email, verifiedAt } = confirmation.link;
  if (email !== user.email) throw ApiError.conflict('The account email changed. Start Google linking again.');
  if (!await verifyPassword(password, user.passwordHash)) {
    throw new ApiError(403, 'Current password is incorrect. Start Google linking again.', 'INVALID_PASSWORD');
  }

  // Serialize the link against logout, a newer password session, password/email
  // changes, and competing links on the same User document. The unique index
  // serializes the same Google subject across different users.
  try {
    const deadline = new Date(Math.min(confirmation.expiresAt.valueOf(), session.expiresAt.valueOf()));
    const result = await User.updateOne({
      _id: user._id, google: null, email, passwordHash: user.passwordHash, 'googleLinkSession.id': session.id,
      $expr: { $lt: ['$$NOW', deadline] },
    }, {
      $set: { google: { sub: subject, linkedAt: new Date(), emailVerifiedAt: verifiedAt } },
      $unset: { googleLinkSession: '' },
    }, { timestamps: false, runValidators: true });
    if (result.modifiedCount !== 1) throw ApiError.conflict('This confirmation is no longer valid. Sign in and try again.');
  } catch (error) {
    if (error?.code === 11000) throw ApiError.conflict('This Google account cannot be linked.');
    throw error;
  }
}
