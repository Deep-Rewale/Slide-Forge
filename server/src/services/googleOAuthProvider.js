import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import env from '../config/env.js';
import { googleSubjectPattern } from '../validators/authSchemas.js';
import { oauthDigest } from './googleOAuthAttempts.js';

const { googleOAuth } = env;
const google = new OAuth2Client({
  clientId: googleOAuth.clientId,
  clientSecret: googleOAuth.clientSecret,
  redirectUri: googleOAuth.redirectUri,
  transporterOptions: { timeout: 8_000, maxRedirects: 0, retryConfig: { retry: 0 } },
  useAuthRequestParameters: false,
});

const googleClaims = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.literal(googleOAuth.clientId),
  azp: z.literal(googleOAuth.clientId).optional(),
  sub: z.string().regex(googleSubjectPattern),
  exp: z.number().int(),
  iat: z.number().int(),
  nbf: z.number().int().optional(),
  nonce: z.string().length(43),
  email: z.string().trim().email().max(254),
  email_verified: z.literal(true),
  hd: z.unknown().optional(),
  name: z.unknown().optional(),
  picture: z.unknown().optional(),
});

export function googleAuthorizationUrl({ state, nonce, codeVerifier }) {
  return google.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    state,
    nonce,
    code_challenge: oauthDigest(codeVerifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
}

export async function verifyGoogleAuthorization(code, { codeVerifier, nonceDigest }) {
  let idToken;
  try {
    const { tokens } = await google.getToken({ code, codeVerifier, redirect_uri: googleOAuth.redirectUri });
    idToken = tokens?.id_token;
  } catch (error) {
    return { error: error?.response?.data?.error === 'invalid_grant' ? 'invalid' : 'unavailable' };
  }

  if (typeof idToken !== 'string' || idToken.length > 16_384) return { error: 'invalid' };
  let payload;
  try {
    const ticket = await google.verifyIdToken({ idToken, audience: googleOAuth.clientId });
    if (ticket.getEnvelope()?.alg !== 'RS256') return { error: 'invalid' };
    payload = ticket.getPayload();
  } catch (error) {
    // Library transport errors have a response or transport code; claim,
    // signature and key-ID failures are ordinary verification errors.
    return { error: error?.response || error?.code ? 'unavailable' : 'invalid' };
  }

  const claims = googleClaims.safeParse(payload);
  if (!claims.success) return { error: 'invalid' };
  const identity = claims.data;
  const now = Date.now() / 1_000;
  if (identity.exp <= now || identity.exp <= identity.iat || identity.iat > now + 60
    || (identity.nbf !== undefined && identity.nbf > now)
    || oauthDigest(identity.nonce) !== nonceDigest) return { error: 'invalid' };
  return { identity };
}
