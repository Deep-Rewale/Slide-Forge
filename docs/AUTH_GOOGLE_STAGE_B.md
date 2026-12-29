# Google Authentication — Stage B backend

The Google backend is implemented behind server flags. Express uses Google's authorization-code flow for identity and issues SlideForge's existing `slideforge_token` cookie after verification. Password authentication, account IDs, roles and workspace ownership use the existing MongoDB records. See [Stage C](AUTH_GOOGLE_STAGE_C.md) for explicit password-account linking and [Stage D1](../artifacts/auth-google-stage-d1/README.md) for the frontend integration.

## API

### `POST /api/auth/google/start`

Send same-origin JSON from the configured callback origin:

```json
{ "intent": "register", "returnTo": "/dashboard" }
```

`intent` is `login` or `register`. `returnTo` is optional: `/dashboard`, `/projects/<24-hex-id>`, and `/presentations/<24-hex-id>` are accepted. Other destinations, query strings, and fragments fall back to `/dashboard`. Normal workspace authorization still applies.

On success, Express sets an opaque HTTP-only browser-binding cookie and returns **200** with `{ "success": true, "data": { "authorizationUrl": "https://accounts.google.com/..." } }`. Navigate the top-level browser to that URL. The authorization URL contains Google's public OAuth parameters, including state, nonce and the PKCE challenge. The verifier, browser binding and client secret are not returned in JSON.

The endpoint returns **404** when Google OAuth is disabled, **403** for a wrong or missing `Origin` or paused registration, **409** for an existing active session or a browser attempt already completing, **429** for throttling, and **503** when the database is unavailable. Invalid input returns **400** (or **415** for a non-JSON body).

### `GET /api/auth/google/callback`

Google redirects the browser here with `state` and `code`, or `state` and `error`. The browser must send the original binding cookie. An enabled callback either sets the existing SlideForge session cookie and returns **303** to an approved workspace path, or returns **303** to `/login` or `/register` with a fixed `google` status flag:

| Status flag | Meaning |
| --- | --- |
| `invalid` | Missing, expired, replaced, replayed or malformed request, rejected code, or failed token verification. |
| `cancelled` | A valid attempt was declined at Google. |
| `unavailable` | The provider or database could not complete the attempt. |
| `active_session` | A SlideForge session is already active. No session is replaced. |
| `not_registered` | No SlideForge account has this Google subject. The login intent does not create users. |
| `use_existing_sign_in` | The email belongs to an existing account. No link or Google session was created. |
| `email_not_supported` | The new account does not qualify under the initial Gmail/Workspace policy. |
| `registration_disabled` | Enrollment was paused before a new account could be created. |

If a claimed guest attempt fails and had an approved project or presentation destination, the redirect includes the stored `returnTo` path so the auth page can keep it for a retry. If the attempt cannot be identified, the error route is `/login` with no return path. Disabled, throttled, and database-not-ready requests return the normal **404**, **429**, and **503** JSON responses. The callback does not reflect Google error descriptions, access tokens, ID tokens, authorization codes, or email addresses back to the app.

## Data and security

- `users.google` is private and optional. It contains `sub`, `linkedAt`, and `emailVerifiedAt`. The partial unique `user_google_subject_unique` index indexes string subjects; the existing unique email index stays in place. Password registration still always writes a password hash. Password login rejects missing hashes with the existing generic message.
- New users need a verified Google email, with either a `gmail.com` address or a signed hosted-domain (`hd`) claim for Workspace. Google accounts using a third-party mailbox without that claim cannot self-register in this stage. Login for a returning subject does not use email to identify the account. Existing profile values are not overwritten on login. Optional imported photos are restricted to `https://lh3.googleusercontent.com`; the backend stores the URL without fetching it. Stage D1 displays the stored avatar with a no-referrer policy.
- `googleoauthattempts` uses MongoDB's unique `_id` index for the browser-binding digest and an `expiresAt` TTL index. Each attempt has independent high-entropy state, nonce and PKCE S256 verifier. One pending attempt is allowed per binding; restarting replaces the pending attempt. An atomic callback claim checks the digest, state, status, and live deadline and removes the verifier and nonce digest from the stored record before exchanging the code. Success blocks a second completion on that binding; password sign-in or logout clears the binding and invalidates its pending attempt when MongoDB is available.
- The Google library verifies the ID-token signature using Google's rotating keys. The backend also requires the expected issuer and client ID, RS256, matching nonce, a valid subject and email, expiry and issue times, and the expected authorized party if present. Tokens are discarded after validation. The only token used by `/auth/me` and protected routes is the existing app JWT.
- Both endpoints are independently rate-limited from password authentication. The flow cookie is host-only, `HttpOnly`, `SameSite=Lax` and short lived; HTTPS uses the `__Host-` prefix and `Secure`. The callback sends `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. Express logs route names rather than query strings. **Configure edge and APM logging** to omit queries for `/api/auth/google/callback` and to redact cookies, authorization headers, and OAuth request/response bodies.

**Session limitation:** Existing SlideForge JWTs are stateless. Clearing cookies on logout or disabling Google OAuth does not revoke already-issued session JWTs. An OAuth outage or full feature disable can lock out Google-only accounts after their existing sessions expire; there is no password recovery or linking workflow in Stage B. Before broad enrollment, agree on the operational recovery procedure.

## Google Cloud configuration

Use **Node.js 22+** and separate Google Cloud projects and clients for development and production. The server pins `google-auth-library` at `11.4.1`.

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). Select or create the development project. In **Branding**, enter the app name, support email and contact email. In **Audience**, choose **External** for users outside your Workspace, and keep the development project in **Testing**. Add your intended tester accounts. The [basic identity scope exception](https://support.google.com/cloud/answer/15549945?hl=en) means that Testing and the tester list alone are not an access-control boundary for these scopes.
2. In **Data Access**, use only `openid`, email and profile (the console can list them as `openid`, `…/auth/userinfo.email` and `…/auth/userinfo.profile`). No Drive or People scopes, additional API enablement, or offline access is needed.
3. Go to **Clients → Create client → Web application**. Leave **Authorized JavaScript origins** blank: this is a server-only flow. Under **Authorized redirect URIs**, enter exactly `http://localhost:5173/api/auth/google/callback` for local Vite. Copy the client ID and secret into `server/.env`; do not place them in `client/.env`, `VITE_*`, or committed files.

**Local `server/.env`:**

```dotenv
CORS_ORIGIN=http://localhost:5173
COOKIE_SECURE=false
GOOGLE_OAUTH_ENABLED=true
GOOGLE_OAUTH_ALLOW_NEW_USERS=true
GOOGLE_OAUTH_CLIENT_ID=<development-web-client-id>
GOOGLE_OAUTH_CLIENT_SECRET=<development-web-client-secret>
GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5173/api/auth/google/callback
```

Use the existing MongoDB and `JWT_SECRET` settings; a stable JWT secret keeps local sessions across restarts. Run `npm run dev` at the repository root and use `http://localhost:5173` throughout the browser flow. Vite forwards `/api` to Express on port `5000`; the registered callback belongs on **5173**. Do not substitute `127.0.0.1`, another port, or a trailing slash unless the registered URI and environment are changed to match. Integration tests exercise the backend without real Google credentials. User-facing Google controls and real-browser verification are later-stage work.

**Future production:** In a separate Cloud project, repeat the setup with the actual service domain. In **Branding**, configure the verified authorized domain and public homepage/privacy-policy URLs; complete any Google brand verification requested. In **Audience**, use **Publish app** for public launch once the project and deployment are ready. Example URI (replace the hostname): `https://slides.example.com/api/auth/google/callback`. Serve the SPA and `/api` over the same public HTTPS origin. Set `CORS_ORIGIN=https://slides.example.com`, keep `COOKIE_SECURE=true`, set `GOOGLE_OAUTH_REDIRECT_URI` to that exact URI, and inject the production client ID and secret server-side. Follow the [existing trusted-proxy setup](DEPLOYMENT.md).

Use the existing deployment command in `server/` to prepare the indexes **before starting the updated production API**, even if Google auth remains disabled:

```powershell
npm run db:indexes -- --apply
npm run db:indexes
```

For rollout, start with both flags `false`. `GOOGLE_OAUTH_ENABLED=true` validates the Google credentials and callback and exposes returning sign-in. `GOOGLE_OAUTH_ALLOW_NEW_USERS=true` additionally allows registration. Pause onboarding by setting only `GOOGLE_OAUTH_ALLOW_NEW_USERS=false` and restarting the API: returning accounts keep their sign-in route. The master flag also lets password authentication run with stale or missing Google credentials. Keep compatible server code and indexes when rolling back feature flags; old password-only binaries cannot sign in Google-only users.

## Verification

Run `npm run test:auth` from `server/`. The tests use real Express and MongoDB with a controlled OAuth transport, locally signed test ID tokens and the actual Google library verifier. They do not make Google authentication requests or prove acceptance of any configured real Google client.

Recorded on Node `22.24.0`: **30/30** OAuth cases, including the production index command against an isolated database; **422/422** smoke assertions; and **135/135** server regressions across Phase 6, Phase 7, Stage I and Stage J.
