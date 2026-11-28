# Phase 6 production audit

See the [final release-gate report](PHASE_6_RELEASE_GATE.md) for superseding test totals, desktop visual verification, advisory dispositions and remaining production blockers.

## Pre-change verification

On 2026-11-28, the server smoke suite passed **422/422** with the bundled MongoDB binary, PPTX verification passed **144/144** OOXML checks, and the Vite production build passed (**831 ms**, 581 modules). The entry bundle measured **389.60 kB / 126.03 kB gzip**. The smoke suite used mock AI and a disposable database; these results do not establish external service readiness.

## Findings, ordered by severity

| Severity | Evidence in the pre-change source | Production impact |
| --- | --- | --- |
| High | `server/src/app.js` trusts one proxy hop unconditionally. `middleware/rateLimiters.js` uses IP-based counters. | Deployments with direct access to Express cannot rely on these counters for abuse or cost control. |
| High | `app.js` sets CORS response policy but does not reject disallowed origins on writes; `routes/authRoutes.js` and upload routes accept browser-submittable requests. | Cookie-authenticated writes need a server-side origin check, including protection against other origins on the same site. |
| High | `services/parsers/{docx,xlsx,pptx}Parser.js` pass compressed uploads directly to document libraries; `services/presentation/renderPresentationService.js` separately reopens Office media. | Compressed input limits do not bound decompression or parser memory. The export path also handles previously accepted files. |
| High | `services/fileService.js`, `services/presentationService.js`, and `services/presentation/renderPresentationService.js` use process-local tracking. `server.js` starts recovery asynchronously; generation has no timeout and reuses the same output key. | Accepted work can be lost on restart; another replica's work can be mistaken for abandoned work. Concurrent exports and cleanup need fencing. |
| High | `config/db.js` disables production auto-indexing with no index verification; `models/User.js` and `models/DocumentContent.js` depend on unique indexes. | A clean production database can accept duplicate identities or duplicate extracted content unless indexes are installed and checked. |
| High | `services/ai/providers` log vendor bodies; Gemini sends its key in the URL. `middleware/requestLogger.js` logs raw request URLs; `errorHandler.js` logs arbitrary error objects. | Operational logs can retain user content, query parameters, or credentials. |
| High | Live adapters lack explicit output and response-body bounds, coordinated deadlines, and usage accounting; `services/ai/aiService.js` has separate repair attempts. | Cost and resource consumption are difficult to bound or attribute; provider errors lack reliable quota semantics. |
| Medium | `services/storageService.js` only supports local paths, copies uploads before deleting staging files, writes PPTX directly to the final name, and suppresses delete failures. | Shared deployments lack an object-storage option; interrupted writes and failed deletes can leave partial files or unreferenced data. |
| Medium | `controllers/healthController.js` always responds 200; DB readiness is based on connection state. | An orchestrator cannot distinguish process liveness from ability to serve data. |
| Medium | Polls in `client/src/pages/ProjectPage.jsx` are interval-based, and `client/src/hooks/useWorkspaceExport.js` eventually instructs users to reload. | Slow responses can overlap polls; long exports can appear failed in the UI. Measure before tuning cadence. |

Ownership checks, schema-validated input, source-citation verification, React text rendering, attachment downloads, and plan-version guards already exist. Keep those behaviors in regression. Citation verification establishes that a reference exists, not that a claim is true; uploaded text remains untrusted input to AI. No production readiness sign-off is implied by this audit.

## Fixes and verification

| Area | Phase 6 disposition and evidence |
| --- | --- |
| Request trust and auth | Exact proxy/origin configuration, server-side write checks, pinned JWT algorithm, no-store API responses, owner check before staging, per-account AI throttle. Phase 6 boundary tests cover browser/direct requests, algorithm selection, and safe request metadata; smoke covers credentials, limits, upload validation and foreign resources. |
| Untrusted files | Streaming Office expansion budget and XML preflight, parser workers with a deadline, allowed image signatures checked before embedding, render deadline and 24 MiB aggregate image budget. Fixture tests check normal archives, budget rejection, unsupported XML declarations and image type mismatch. Earlier upload, OCR and native export checks still run. |
| Durable work and artifacts | Atomic MongoDB claims, attempt-scoped outputs, parsed-content revisions, bounded backoff, owner-scoped status, filesystem and S3-compatible storage. A disposable WiredTiger database retained queued work across restart; duplicate claim workers dispatched once, stale writes failed the token filter and exhausted work became terminal. The S3 suite exercised a simulated signed HTTP endpoint, including read bounds and failures. |
| MongoDB and operations | URI validation, audited/explicit index creation, required-index readiness, bounded pool and shutdown, JSON logs and request IDs. The persistent test rejects missing indexes, verifies the explicit index install and duplicate-email failure, and runs a separate namespace backup/restore drill. |
| AI | Centralized configuration, header-only credentials, safe logs, bounded payloads, explicit transient retry, timeouts, cancellation and usage counters. Contracts were checked against the official links in [AI_PROVIDERS.md](AI_PROVIDERS.md); HTTP fixtures cover both adapters. Both live test commands reported `SKIP`; no account or real request was verified. |
| Client UX and status | Project polls wait for the previous batch; long exports continue checking at a slower cadence without forcing a reload. Status queries project the needed fields and project outlines omit unused analysis. |
| Dependencies | Added server-only `@aws-sdk/client-s3` 3.1179.0 and `yauzl` 3.4.0. Existing renderer and data model remain canonical. `npm audit --omit=dev` reported 2 high and 2 moderate server advisories involving existing PptxGenJS/ExcelJS dependency chains; see [SECURITY.md](SECURITY.md). Client production dependency audit found zero. |

### Performance observations

Windows, Node 22.18.0, local fixture runs. Small samples here are not throughput or production sizing claims.

| Measurement | Baseline | Phase 6 |
| --- | --- | --- |
| 20 MiB staged file publication, median of seven filesystem operations; staging itself excluded | Replayed copy + unlink: 8.33 ms | Same-volume rename: 0.53 ms |
| BSON status read, synthetic 60-slide fixture with equivalent metadata | 25,441 bytes | 189 bytes for the plan-title projection with the same synthetic metadata (99.3% reduction); real bytes vary with warnings and metadata |
| PDF / DOCX / XLSX / PPTX / OCR fixture, one sequential sample, milliseconds from parse start to result | 104 / 39 / 27 / 13 / 341 (in-process, no worker startup) | 151 / 216 / 526 / 159 / 316 (isolated, includes worker startup and archive preflight for Office) |
| Observed max RSS at fixture result samples, same parser sequence | 157 MiB | 116 MiB; samples include child threads but are not peak allocation measurements |
| 15-slide worker render plus OOXML validation | Original deterministic package size: 247,048 bytes; no comparable pre-change duration captured | 298 ms, same 247,048 bytes; RSS sampled at 113 MiB |
| 60-slide layout and save-payload serialization | Existing baseline paths kept | 0.46 ms to compute 60 layouts without DOM painting, 0.062 ms average to serialize a 24,048-byte plan over 100 iterations. These are CPU microbenchmarks, not browser thumbnails or network save latency. |

Worker startup and Office preflight add noticeable fixed cost for small files in exchange for bounded CPU work away from the request event loop. Poll batches now serialize rather than overlap; export polls fall from around 70/min at 850 ms to around 20/min at 3 sec on long-running responsive requests. No before/after browser paint, worst-case corpus, remote storage throughput, or production-scale concurrency benchmark was completed.

### Preview and PowerPoint

The deterministic preview/export test checks title, agenda, chart, table and conclusion across Professional, Minimal and Dark. It checks editable titles, native numbered bullet paragraphs, native charts and tables with source data, and absence of speaker notes in the preview layout. The existing PPTX suite verifies images, notes, native chart workbooks, source footers, overflow warnings and ZIP/XML validity. Workspace smoke verifies edited text, table/chart values and notes after re-export.

Browser CSS and PowerPoint use different text and chart engines. PowerPoint may wrap or substitute fonts differently, recalculate chart axes and labels, and split or truncate wider tables. The preview simplifies parts of the layout and media placement. Phase 6 checks structural/content parity; desktop visual parity and third-party editor compatibility were not reverified.

### Release gates

- Confirm both live AI contracts with authorized credentials, an available model and a cost cap.
- Run the production runbook against the selected Atlas or persistent MongoDB and private storage credentials, including an object restore and a representative owner-scoped download. Local WiredTiger and simulated S3 results do not establish those external permissions or private bucket policy.
- Review remaining dependency advisories and parser/worker resource containment; enforce ingress and provider-wide budget limits. Phase 6 recommends a single API instance until replica-wide abuse controls are in place.
- Decide retention for child records of deleted projects and rehearse cleanup/restore at production size.

### Final local verification

| Check | Result |
| --- | --- |
| `npm run smoke` from `server/` | **422 passed, 0 failed**, including the theme and renderer-version fields in the projected status response |
| `npm run verify:pptx` from `server/` | **144/144** inspections; nine decks written and one in-memory determinism scenario |
| `npm run test:phase6` from `server/`, with MongoDB tools enabled | **13 passed, 0 failed, 0 skipped**, including the backup drill |
| `npm run build` from the root | **Passed**; 581 modules, 514 ms locally, entry bundle 389.60 kB / 126.03 kB gzip |
| API boot with `NODE_ENV=production` against disposable WiredTiger and local storage | **Passed**: `/api/health/ready` 200 with DB and storage healthy and AI unconfigured; built SPA 200; graceful shutdown exit 0 |
| `npm run test:ai:integration -- openai` and `-- gemini` | Both reported **SKIP**; no outbound completions |
