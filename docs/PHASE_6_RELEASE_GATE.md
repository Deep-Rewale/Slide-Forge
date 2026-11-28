# Phase 6 final release gate

**2026-11-28 — local verification passed; production sign-off is pending. Phase 7 is on hold.** No deployment, external restore, cloud provisioning, or billable AI request was performed.

## Status

| Gate | Status | Evidence or remaining requirement |
| --- | --- | --- |
| Automated tests | **PASS** | 422 smoke assertions and 16 Phase 6 tests; 0 failures and 0 skips in those suites. |
| PPTX verification | **PASS** | 144/144 OOXML inspections; nine written decks and one in-memory determinism scenario. |
| Client build | **PASS** | Production Vite build, 581 modules. |
| Production boot and graceful shutdown | **PASS — local** | `NODE_ENV=production` against disposable WiredTiger and private local storage. SPA, live and ready returned 200; graceful shutdown exited 0. |
| Security regressions | **PASS — local** | Allowed and denied browser origins, production `Secure`/`HttpOnly`/`SameSite=Lax` cookie attributes, owner scoping, upload bounds, document-archive limits, and rejection of invalid provider responses. This did not traverse a production TLS proxy. |
| Persistent job recovery | **PASS — local** | Persisted jobs survived a WiredTiger restart; duplicate dispatch, stale claim and exhausted attempt behavior checked. |
| Storage abstraction and temporary cleanup | **PASS — local** | Persistent filesystem and simulated signed S3 HTTP endpoint; owner-scoped PPTX download, staged file expiry, and deleted-project dry run/apply regressions. |
| Health/readiness | **PASS — local** | Production-mode live/ready 200 with dependencies; separate dependency-failure test returned 503 for readiness. |
| OpenAI | **PENDING — NOT VERIFIED** | No authorized credential or live request. |
| Gemini | **PENDING — NOT VERIFIED** | No authorized credential or live request. |
| Intended production MongoDB | **PENDING — NOT VERIFIED** | Only the loopback development database and disposable WiredTiger were available. Verify connection and required indexes with the intended runtime account. |
| Intended production storage | **PENDING — NOT VERIFIED** | Confirm the chosen private volume or S3 endpoint, access policy, actual object permissions and owner-scoped export/download on staging. |
| Actual staging ingress and operations | **PENDING — NOT VERIFIED** | Verify frontend/API URLs, TLS, forwarded headers, CORS, secure cookie round trip, ingress body/request limits, live/ready probes, shutdown, job recovery, and scheduled cleanup with the deployment platform. An authorized staging target was not supplied. |
| Production restore | **PENDING — NOT VERIFIED** | Local DB plus filesystem restore passed. Repeat against the selected database and storage in an isolated environment. |
| Desktop PowerPoint visual parity | **PASS — focused fixture scope** | Actual Microsoft PowerPoint 16.0 compared with Chromium. Two defects found, fixed and rechecked; differences below. |
| Dependency review | **PASS — residual advisory accepted** | Zero high or critical entries in the final server audit; two moderate package entries cover one advisory outside the app's exercised call path. Client audit clean. |
| Deleted-project retention | **PASS — policy and local tooling** | Dry run/apply preserves active projects and removes eligible orphan records and files. **PENDING**: schedule and monitor the maintenance window on the intended deployment. |

## Live AI evidence

| Provider | Configured default; live model | Authentication/request | JSON parse | Zod `PresentationPlan` | Live latency | Status |
| --- | --- | --- | --- | --- | --- | --- |
| OpenAI | `gpt-4o-mini`; unobserved | Not attempted | Not run | Not run | N/A | **PENDING — NOT VERIFIED** |
| Gemini | `gemini-2.5-flash`; unobserved | Not attempted | Not run | Not run | N/A | **PENDING — NOT VERIFIED** |

Both adapters were exercised with controlled HTTP fixtures: credential failures, malformed vendor envelopes, response bounds, quota responses, cancellation, and deadlines; transient retry and single-shot behavior were checked separately. Smoke covers malformed model JSON, schema rejection, and bounded schema repair. This is evidence of local error handling, not evidence of live provider error semantics. Do not deliberately exhaust live quota. The opt-in probe now uses a single synthetic `PresentationPlan` request without retries and records the fields above without logging response bodies or credentials.

## Local restore evidence

MongoDB Database Tools 100.13.0 restored the named application database into a disposable WiredTiger namespace. Unique email and extracted-file indexes were present. The copied CSV source and generated PPTX matched their original bytes; the restored application returned HTTP 200 for the authenticated normalized source and returned the same PPTX bytes on download. The dump was scoped to the application database; it excluded MongoDB system collections and an injected signing-secret sentinel. Only `uploads/` and `generated/` were copied, excluding `.env` and staging. Account password hashes and user-supplied content are still sensitive backup data; the test does not certify arbitrary uploads are secret-free.

The restored app was exercised in test mode. An initial combined restore/production-boot probe hit a MongoDB selection error in its child index-check process; the separate restore check passed, and the independently rerun production-mode boot/index check passed against a fresh disposable database. A production-mode restore on deployment infrastructure remains pending.

## Visual findings

Opened three 15-slide decks exported through the app in actual PowerPoint. Compared 19 browser/desktop slide pairs: all 11 requested visual slide types on Professional (including both timeline and process), plus title/chart/table/image on Minimal and Dark. PowerPoint exposed native charts, tables and speaker notes in all three decks.

- **Actual defects, fixed:** A wide image was stretched into its frame in PowerPoint; the renderer now centers it with its intrinsic aspect ratio. Fitted text inserted hard line breaks inside a single bullet, creating extra native bullet paragraphs; PowerPoint now wraps one paragraph per item. All three regenerated decks reopened; the picture aspect was **2.4636**, matching the source, and COM reported **one native bullet paragraph** for the wrapped image-slide point.
- **Expected differences:** Native chart axes/gridlines, table row heights and numeric alignment, the export's image frame, font weight/wrapping and spacing, and some card/shape decorations differ from the simplified browser rendition. Theme palettes, large layout regions, placements and source-footer positions were consistent on the sampled slides. No remaining content clipping was seen in the representative sample. This does not certify pixel parity, other desktop viewers, or worst-case content.

## Dependency decisions

| Advisory | Production path and disposition | Upgrade risk |
| --- | --- | --- |
| [`GHSA-5p2g-fcmc-qvqq`](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq) — `image-size`, high (JXL/HEIF) | In the renderer dependency tree; those formats are outside the signature allowlist. Removed from the production audit by pinning `image-size` **2.2.0**, also used for actual picture sizing. | Scoped override for PptxGenJS; preserves **4.0.1**. Smoke, native editable output and desktop visual retest passed. npm otherwise suggested downgrading PptxGenJS. |
| [`GHSA-w3rx-r6r6-pgpr`](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr) — `image-size`, high (ICNS) | Same dependency path; ICNS is outside the allowed formats. Fixed with the same scoped pin. | Same compatibility scope and verification. |
| [`GHSA-w5hq-g745-h8pq`](https://github.com/advisories/GHSA-w5hq-g745-h8pq) — `uuid`, moderate via ExcelJS 4.4.0 | Production XLSX parsing loads ExcelJS. The package's only UUID import/call site uses `v4()` without a supplied buffer for conditional-format writing; the advisory is for v3/v5/v6 with a supplied buffer. `uuid` and its parent `exceljs` are two npm entries for the same issue. | Patched `uuid` 11.1.1 exists with CommonJS exports; forcing it crosses ExcelJS's declared major range and was not justified for an unreachable path. npm's automatic suggestion is an ExcelJS downgrade. Accepted; review with the next ExcelJS update. |

## Commands and manual checks executed

- In `server/`: `npm install --ignore-scripts`; `$env:MONGOMS_SYSTEM_BINARY=(Resolve-Path '.mongodb/bin/mongod.exe').Path; npm run smoke`; `npm run test:phase6` with `SLIDEFORGE_MONGO_TOOLS` pointing to the MongoDB Tools 100.13.0 `bin` folder; `npm run verify:pptx`.
- At repo root: `npm run build`; `npm audit --omit=dev --prefix client`. In `server/`: `npm audit --omit=dev --json`; `npm ls pptxgenjs image-size exceljs uuid`; `npm view uuid@11.1.1 exports --json`. The final server audit reports two moderate entries; its nonzero advisory result is expected.
- In `server/`: `npm run test:ai:integration -- openai` and `npm run test:ai:integration -- gemini` with the live billing gate disabled; both printed `SKIP`.
- Disposable local boot: `NODE_ENV=production`, `node scripts/db-indexes.mjs --apply`, then `node --input-type=module -e` importing `./src/server.js`; issued HTTP requests for `/`, `/api/health/live`, `/api/health/ready`, and `POST /api/auth/logout` with allowed/denied origins; sent application `SIGTERM` via the test process's IPC handler.
- Disposable restore: `mongodump --uri <local-source> --archive=<scratch-file> --gzip`; `mongorestore --uri <disposable-target> --archive=<scratch-file> --gzip --nsFrom=slideforge_dev.* --nsTo=sf_release_restore.*`; copied the two storage prefixes and verified them through the isolated app. The Phase 6 suite also invoked `node scripts/storage-cleanup.mjs` and `node scripts/storage-cleanup.mjs --apply` against a separate disposable namespace.
- Desktop visual QA: `New-Object -ComObject PowerPoint.Application`, `Presentations.Open`, and `Slides.Item(...).Export(...,'PNG',960,540)` for desktop comparison with Chromium captures. Re-rendered with the local `renderPresentation` entry point and rechecked actual PowerPoint shapes and bullet paragraphs.

**Decision:** Phase 6 is not signed off for production. The remaining gates are authorized live OpenAI and Gemini checks, the intended deployment environment and restore rehearsal, and scheduled retention maintenance. Phase 7 is not cleared to begin.
