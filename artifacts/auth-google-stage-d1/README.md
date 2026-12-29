# Stage D1 — Google authentication visual review

These screenshots use the production client build and a controlled Google fixture. The displayed accounts and email addresses are test data.

| Screen | Desktop | Tablet or mobile |
| --- | --- | --- |
| Sign in | [Desktop](login-desktop.png) | [Tablet](login-tablet.png) |
| Create account | [Desktop](register-desktop.png) | [Mobile](register-mobile.png) |
| Account settings | [Disconnected](account-google-settings.png) · [Connected](account-google-connected.png) | — |
| Confirm Google connection | [Desktop](linking-confirmation.png) | [Mobile](linking-confirmation-mobile.png) |

## Implementation

- Login and registration use Google's official color mark and Google Sans Medium with the dark button palette from the [Google branding guidelines](https://developers.google.com/identity/branding-guidelines). The current Studio auth and account layouts use a single dark color scheme.
- Google sign-in sends the appropriate intent and an approved workspace path. After the callback, the existing `AuthContext` restores the SlideForge cookie session via `/auth/me`. When a callback identifies a failed or cancelled attempt, the approved destination is retained for retry and the consumed OAuth parameters are removed from the address bar. No Google tokens are stored in the browser.
- **Account → Google connection** displays connection status. An eligible password session can start linking. A matching, live confirmation shows the verified Google email and requires the current password and an explicit submit. Confirmation sends the opaque status `ETag` in `If-Match`. A failed sign-out with `503` keeps the session active and offers **Retry sign out**.
- The workspace avatar uses the approved stored image with `no-referrer`, fixed dimensions, and an initials fallback. Google registration can supply a photo. Linking and returning sign-in preserve the existing avatar, including any selected photo.

## Changed files

| Area | Files |
| --- | --- |
| React entry points and styling | `client/src/pages/LoginPage.jsx`, `client/src/pages/RegisterPage.jsx`, `client/src/layouts/AppLayout.jsx`, `client/src/components/routing/ProtectedRoute.jsx`, `client/src/components/ui/PasswordField.jsx`, `client/src/studio.css` |
| OAuth UI, state and requests | `client/src/components/auth/{GoogleSignIn,GoogleConnectionDialog,AccountAvatar}.jsx`, `client/src/hooks/useGoogleAuth.js`, `client/src/context/AuthContext.jsx`, `client/src/services/auth.service.js` |
| Branding assets | `client/src/assets/google-g.png`, `client/src/assets/fonts/google-sans-medium.woff2`, `client/src/assets/fonts/google-sans-OFL.txt` |
| Express | `server/src/routes/authRoutes.js`, `server/src/controllers/googleAuthController.js`, `server/src/services/googleOAuthAttempts.js`, `server/src/app.js` |
| Test fixtures and entry point | `client/package.json`, `client/test/auth-google-ui.test.mjs`, `server/test/{auth-google-link.test,auth-google-rollout.test,google-oauth-fixture}.mjs` |
| API documentation | `docs/AUTH_GOOGLE_STAGE_B.md`, `docs/AUTH_GOOGLE_STAGE_C.md` |

The public `GET /api/auth/capabilities` returns only `googleLogin` and `googleRegistration`. The former also gates the account settings control. The status read exposes the verified email only after checking the browser, user, session, expiry and current account email. The production image policy adds only `https://lh3.googleusercontent.com`. No new database fields, indexes, credentials or OAuth scopes are needed for Stage D1.

## Reproduce the visual review

From `client/` on Windows PowerShell, with Playwright Chromium installed and the local MongoDB test binary available:

```powershell
npm run build
$env:SLIDEFORGE_AUTH_D1_REVIEW = '../artifacts/auth-google-stage-d1'
npm run test:auth-ui
```

The eight browser tests cover 1440 px desktop, 820 px tablet and 390 px mobile; keyboard navigation and dialog focus; password auth; Google enrollment and returning login; provider errors and cancellation; pending email and `If-Match`; expired confirmations and session changes; avatar privacy and fallback; and retryable logout. The backend uses isolated MongoDB and locally signed test tokens passed through the real Google verifier, with Google network requests replaced by fixtures.

The production build passed, along with 8 browser auth tests, 40 frontend regression tests, 46 server auth tests, 422 smoke assertions, and 180 server regressions across Phases 6–7 and Phase 8 Stages C–J.

Stage D1 has not been deployed or tested with real Google credentials. If the OAuth callback is disabled, throttled, or rejected before the app redirect, it still returns the existing API error response. Visual approval and live-account verification remain pending.
