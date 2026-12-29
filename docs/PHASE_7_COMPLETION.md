# Phase 7 completion — local integration verified

Phase 7 implementation is complete through Stage I and awaiting review. Production sign-off is still open: no authorized OpenAI/Gemini calls, deployed environment, or real S3 account was exercised. Desktop PowerPoint was verified on one Windows Office build. Phase 8 and Phase 9 implementation have not begun.

## Stages and final architecture

| Stage | Capability |
| --- | --- |
| A | [Architecture audit](PHASE_7_AUDIT.md): plan and source boundaries, browser/renderer parity, quality and safety design. |
| B | [Deterministic rules](QUALITY_ENGINE.md): 33 identified checks, bounded measured findings, severity and category counts, report serialization. |
| C | Owner-scoped Quality API, persistent revision-bound reports and leased jobs. |
| D | Quality inspector with status, filters, and slide navigation. |
| E | [Safe fixes](PHASE_7_STAGE_E.md): measured overlap, position-only preview, signed per-review token, explicit approval, automatic reanalysis. |
| F | [AI critique](PHASE_7_STAGE_F.md): bounded opt-in advice using source locators and declared purpose/audience; no content writes. |
| G | [Headline refinement](PHASE_7_STAGE_G.md): one supported extractive operation, original/proposed slide preview, accept or reject, expiration and eligibility checks. |
| H | [History and export](PHASE_7_STAGE_H.md): immutable checkpoints, read-only preview, deterministic comparison, restore and revision-bound PPTX artifacts. |
| I | [Final integration](PHASE_7_STAGE_I.md): cross-feature fixes, local production-build walkthrough, regression, restart and configuration verification. |

Express authenticates sessions and scopes presentation access by both presentation owner and current parent project. `Presentation.planVersion` is the sole optimistic editing revision. Source reads identify the normalized document by file ID, extraction document ID, processing revision and update time; an independent source epoch fences publication across normal file mutations. Report, critique, refinement, planning and render slots use the existing Mongo-backed queue. Source binaries and PPTX bytes use private local/S3-compatible storage. The approved editor consumes the saved plan and shared preview layout, and uses a distinct in-memory editor history. One-document reviewed writes save the next revision and deterministic lease together; historical versions do not store copied binaries.

### API overview

Paths below are relative to `/api/presentations/:presentationId`. Private responses are non-cacheable. The [stage documents](PHASE_7_STAGE_I.md) and Zod route schemas describe precise inputs, limits, and terminal states.

| Path | Purpose |
| --- | --- |
| `GET /`, `PATCH /`, `DELETE /`, `POST /regenerate` | Read/edit the current deck or brief, delete, and start full replanning. Editable fields require the expected revision. |
| `POST /slide-assets`, `POST /slides/:slideNumber/regenerate` | Resolve preview data or return a source- and revision-checked draft slide. |
| `POST /quality/analyze`, `GET /quality`, `GET /quality/status` | Queue or reuse deterministic work and read the current report or status. |
| `POST /quality/fixes/{preview,apply}` | Review and explicitly approve one to eight compatible fixes bound to a report and revision. |
| `POST /quality/critique`, `GET /quality/critique[/status]` | Explicit advisory review request, current result and lifecycle. |
| `POST /quality/refinements`, `GET /quality/refinements[/:proposalId[/status]]`, `POST /quality/refinements/:proposalId/{apply,reject}` | Request and review a narrow, time-limited choice; explicitly accept or reject. |
| `GET /versions`, `POST /versions`, `GET /versions/:versionId`, `GET /versions/:versionId/slides/:slideNumber/asset`, `POST /versions/:versionId/restore` | Paginated immutable history, named checkpoint, saved comparison, historical asset preview, and confirmed restore. |
| `POST /generate`, `GET /status`, `GET /export-review`, `GET /download`, `DELETE /generated-file` | Queue, inspect, download and remove a bound editable artifact. Optional download revision and job ID add a client expectation to the server's current-only check. |

### Quality registry — 33 rules

The canonical IDs, default severities and messages are in [`qualityRules.js`](../server/src/services/presentation/quality/qualityRules.js). The table groups them by report category.

| Category | Registered rule IDs |
| --- | --- |
| Content (4) | `empty-slide`, `missing-title`, `excessive-bullets`, `repeated-bullets` |
| Structure (5) | `duplicate-slide`, `missing-opening`, `missing-conclusion`, `excessive-sections`, `repeated-layout` |
| Readability (4) | `long-bullet`, `excessive-text`, `small-text`, `small-table-text` |
| Layout (5) | `element-outside-bounds`, `element-exceeds-bounds`, `invalid-element-bounds`, `element-overlap`, `excessive-empty-space` |
| Consistency (5) | `inconsistent-title-size`, `inconsistent-body-size`, `inconsistent-footer`, `inconsistent-margins`, `inconsistent-spacing` |
| Data (9) | `empty-table`, `missing-table-headers`, `excessive-table-rows`, `excessive-table-columns`, `missing-chart-data`, `empty-chart-series`, `invalid-chart-data`, `excessive-chart-categories`, `missing-chart-labels` |
| Completeness (1) | `missing-image` |

Reports use stable rule keys and revision-local slide ordinals, deterministic finding order and occurrence IDs, caps of 500 listed findings with uncapped measured totals, and schema/identity validation on read. Repeated bullets and duplicate slides normalize content, and equivalent AI findings are deduplicated separately. Stage E eligibility is assessed only for a supported, measured overlap and revalidated with uncapped pre/post findings. Critique remains a separate `ai` origin, advisory channel. A finding's severity, a verified locator, a layout estimate, or an exact-text refinement is not evidence of factual or semantic correctness.

## Freshness and invalidation matrix

“Stale” means the old payload or approval cannot act as current; its metadata can remain visible. A superseded pending job can physically remain until its worker retires or a newer explicit request replaces it, but cannot publish a current result. Rejected and consumed refinements can be displayed as terminal history, with no usable proposal. “Same” preserves the existing binding and normal expiry. “Editor save” denotes one accepted plan/theme PATCH, including a grouped edit. An outdated or busy restore is rejected before mutation.

| Operation | `planVersion` | Deterministic report / job | AI critique report / job | Fix token | AI refinement | Checkpoints | Active export | Published PPTX |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Manual draft, edit before save | Same on server | Same server-side; hidden for dirty draft | Same server-side; hidden for dirty draft | UI fenced while dirty | UI fenced while dirty | Same | Accepted job still describes saved deck | Current for saved deck; UI distinguishes pending edits |
| Autosave or explicit editor save | +1 on success | Stale / superseded | Stale / superseded | Invalid | Stale or terminal | None added | Superseded atomically | Stale, retained |
| Slide addition | +1 on save | Stale / superseded | Stale / superseded | Invalid | Stale or terminal | None added | Superseded on save | Stale, retained |
| Slide deletion | +1 on save | Stale / superseded | Stale / superseded | Invalid | Stale or terminal | None added | Superseded on save | Stale, retained |
| Slide reordering | +1 on save | Stale / superseded | Stale / superseded | Invalid | Stale or terminal | None added | Superseded on save | Stale, retained |
| Theme change | +1 on save | Stale / superseded | Stale / superseded | Invalid | Stale or terminal | None added | Superseded on save | Stale, retained |
| Layout or placement override | +1 on save | Stale / superseded | Stale / superseded | Invalid | Stale or terminal | None added | Superseded on save | Stale, retained |
| Single-slide regeneration | Same for a suggestion; +1 only when saved | Same until save | Same until save | Same until save; dirty UI fenced | Same until save; dirty UI fenced | None added | Request rejects render-busy; save follows editor path | Same until save |
| Full replanning | +1 when launched | Stale / superseded | Stale / superseded | Invalid | Stale or terminal | Previous compatible plan captured | Blocked while rendering | Old pointer and bytes retired |
| Stage E confirmed fixes | +1 on apply | Stale / new queued analysis | Stale / superseded | Consumed; remaining old tokens invalid | Stale or terminal | Compatible preceding state captured | Apply rejects render-busy | Stale, retained |
| Stage G accepted refinement | +1 on apply | Stale / new queued analysis | Stale / superseded | Invalid | Consumed; old content no longer actionable | Compatible preceding state captured | Apply rejects render-busy | Stale, retained |
| Undo / redo | +1 when saved | Stale / superseded | Stale / superseded | Invalid | Stale or terminal | None added | Superseded on save | Stale, retained |
| Historical restoration | +1 on commit | Stale / new queued analysis | Stale / earlier work retired | Invalid | Stale or expired; earlier work retired | Predecessor kept atomically; oldest may rotate out | Restore rejects render/planning-busy | Stale, retained |
| Source reprocessing | Same | Busy hides report; new tuple stales report / supersedes job | Busy or changed key stales report / job | Invalid during processing and after new extraction | Ineligible or stale | Saved history retained; derived dependencies may be lost | Publication fenced; invalid work retires | Stale; can rebuild after processing |
| Source deletion / replacement | Same for availability change | Old tuple stale / superseded | Old context stale / superseded | Invalid | Stale / ineligible | Text and saved data retained; restore refuses missing/mismatched originals | Publication fenced | Stale; renderer may export supported fallbacks |
| Relevant provider/model change | Same | Same | Stale / old binding cannot publish as current | Same | Stale on binding change | Same | Same | Same |
| Relevant renderer configuration change | Same | Table geometry/quality version changes stale report / job; unrelated export settings do not | Stale when critique layout/quality inputs change | Invalid when deterministic binding changes | Stale when critique binding changes | Same subject to supported schemas | Renderer identity mismatch prevents publication | Stale; regenerate |
| History read, compare, or named create | Same | Same | Same | Same | Same | Read-only; explicit create adds/deduplicates | Same | Same |
| Review-only generation, reject, or export/download | Same | Same unless explicitly reanalyzing | Only an explicit critique request creates a job | Same unless analysis identity changes | Request/preview is read-only to the plan; reject is terminal | Same | One job slot; duplicate active requests conflict | Replaced only by successful publication; missing/corrupt file becomes retryable |

Current UI data are refreshed on normal polling/focus and checked again at mutation/download time. No push invalidation exists across tabs. A stale screenshot in an idle tab cannot authorize a write or download.

## Concurrency, persistence, and recovery

- One in-process drain per job kind, a two-second idle poll, ten-minute leases, two durable attempts, and fenced backoff. Where applicable the token is combined with job identity, saved plan revision, source epoch, provider/configuration identity or deadline. An old completion/failure cannot advance or clear a replaced slot. No distributed exactly-once guarantee for vendor calls; an interrupted attempt may be retried.
- Tests use held publication/write boundaries, distinct old/new tokens and explicit expiry; they cover edits during deterministic/AI/PPTX work, source churn, two-tab fixes, duplicate refinement apply, expiry, old approvals, save versus restore, render-busy restore, duplicate exports, and downloads overlapping a saved edit. Presentation and project deletion tests held the render after its storage write. New publish attempts are refused; exhausted or lease-less work resolves to retryable state.
- Process restart verification reclaims persisted expired leases for Quality, critique, refinement and export, preserving saved plan, checkpoint and artifact identities that were already published. Readiness and owner routes fail closed when the application loses its Mongo connection; later reads verify the persisted state again.
- Eight checkpoints per presentation, 512 KiB per entry, 90 days of access, four metadata entries per page. Age pruning is via `storage:cleanup -- --apply`, while count is enforced at insertion. Rollback saves the predecessor, restored current plan and deterministic job in one write on standalone MongoDB. The size check was exercised with a valid 60-slide edit that exceeded the checkpoint budget, including refusal to overwrite it when a restore could not preserve it.
- Draft undo/redo resets on reload. Historical versions, plan, published IDs and checksums survive reload and API restart. Deleting a presentation removes its history; deleting a project immediately blocks reads and leaves aged orphan records for maintenance. Expired proposals are unservable and capped at one slot per deck; the slot is replaced by the next proposal or removed with the deck. Checkpoints do not extend a user-deleted upload's lifetime.
- Storage publication uses immutable files plus a fenced pointer; an ambiguous commit keeps bytes for reconciliation. Unreferenced objects are eligible after the 24-hour grace period. A dry run and an applied retention test removed expired history while keeping the still-referenced file. There is no transaction between several MongoDB documents and external storage; overlapping project/source deletion and out-of-band storage changes are limitations. A response already transmitting cannot be taken back.

## Security and data preservation

The authenticated route tests checked 401 and foreign-account 404 responses for 25 presentation, review, checkpoint and export route operations. Tests cover strict shapes, batch size, payload limits/413, owner-approved HMAC replay rejection, 30-minute proposal expiry, and current-only integrity-protected downloads. Global API and auth throttles apply along with action-specific limits for paid AI work, version writes and export generation. Cookies are HTTP-only, SameSite=Lax, and secure in production; the API checks allowed write origins. Private route payloads exclude storage keys, vendor credentials, internal prompts/completions and raw vendor errors.

Source text is untrusted prompt data. Critique and refinement serialize bounded excerpts under separate instructions, use verified locators and strict IDs, and give the model no direct plan mutation or tool access. Tests exercise untrusted strings, malformed completions, transport errors, quota responses, and sanitized errors. Remaining limits include per-process rate budgets, provider spending during retried leases, untrusted parser inputs, and no independent production security assessment. An AI suggestion is never treated as proof of a source claim.

The live text deck exercised `120 units`, `98.5%`, `$1.2M`, and `2026-09-30`; fix and refinement assertions compare all unaffected slide fields, including source locators and notes. The data deck exercised real grid labels and values, a native chart workbook and table, source image references, notes, slide order and dark theme. Fixes only adjust approved coordinates; headline proposals keep the exact line in place and change only the one title. A version reads without advancing `planVersion`; restore uses the stored slide order and layout. Exports render a saved plan with existing documented fit, visual availability and truncation warnings; some content may be reduced by renderer limits.

### Source formats verified

Each format was uploaded and inspected through the real app. The larger plan cited all seven formats, ran deterministic Quality and AI critique with eight source identities, then exported from real source data. Refinement eligibility depends on the visible headline and resolvable cited excerpts, not the file extension; the positive live case used text. A format can provide supporting evidence without producing a native chart, table or image.

| Format | Extraction and locator verified | Relevant limitation |
| --- | --- | --- |
| PDF | Text and page reference | Reading order can vary; scanned/image-only PDFs are not guaranteed to yield usable text. |
| DOCX | Paragraph locator, text and table extraction in parser regressions | Complex styles and pagination are not reproduced; media matching is bounded. |
| XLSX | Sheet/cell references and numeric grids | Formulas are not recalculated by SlideForge; grid previews and chosen export ranges are bounded. |
| CSV | Row locator, table and numeric series; real reprocess changed the normalized revision | Delimiter and numeric inference depend on source data and supported formats. |
| PPTX input | Slide/shape locator, extracted text and native input table | Ingests content, not the original masters, slides, animations or transitions. |
| TXT | Line locator, source inspector, extractive refinement | No built-in table or design representation. |
| Supported images | PNG OCR region locator and native picture export; configured raster handling | OCR quality and media availability vary; parser regressions do not prove all images embed. |
| Multiple sources | Eight files in one plan; formats verified against source locators | Selection, extraction, digest and prompt limits apply; source links are not proofs of claims. |

## Local measurements and verification

Windows loopback, production client build, Chromium reduced-motion mode, Express development service, standalone MongoDB, local storage, mock AI. Sample timings are single walkthrough observations and include UI polling where applicable, so the browser's 6-slide Quality observation is not directly comparable to the 24-slide API observation.

| Operation | Measured elapsed |
| --- | ---: |
| Upload/process eight files including PNG OCR | 2,337 ms |
| Planning, 6 / 24 slides | 195 / 158 ms |
| Editor navigation to visible canvas, 6 / 24 slides | 1,453 / 882 ms |
| Deterministic report, 6 slides (UI) / 24 slides (API) | 2,438 / 30 ms |
| Deterministic engine, 60-slide CPU fixture, isolated | 5.6 ms median; 6.7 ms max; 16,955-byte report |
| Critique, 6 slides (UI) / 24 slides (API) | 2,397 / 147 ms |
| Eligible refinement to preview, 6 slides (UI) | 2,417 ms |
| History metadata API / restore confirmation through UI | 12 / 125 ms |
| Editable PPTX, 6 slides after restore / 24 slides / 24 after source reprocess | 606 / 619 / 1,452 ms |

The measured presentation BSON records were 26,576 bytes (6 slides, four checkpoints) and 82,147 bytes (24 slides, one checkpoint), including 17,317 / 25,275 bytes of BSON history envelopes. The metadata page was 951 JSON bytes and the 24-slide report 4,805 JSON bytes. Output files were 93,425 and 524,756 bytes. API working set was 110.5 → 114.2 MiB, private memory 132.7 → 135.0 MiB; shared local MongoDB working set was 63.4 → 65.2 MiB, private memory 193.8 → 193.8 MiB. These are before/after samples, not peak measurements or a leak/load assessment. Capacity planning needs sustained load and production-like storage.

Local verification exercised production-build auth, dashboard, project navigation, upload/source inspector, editor, and all review and history dialogs. Browser suites cover keyboard handling, focus return, reduced motion, responsive layouts and stale/failure/retry states. This is integration and regression coverage, not a full accessibility audit.

| Suite | Baseline | Stage I |
| --- | ---: | ---: |
| Phase 7 server, including E/F/G/H | 101/101 | 111/111 |
| Phase 6 | 16/16 | 16/16 |
| API smoke | 422/422 | 422/422 |
| Editor and Quality browser | 16/16 | 16/16 |
| Stage H history browser | 2/2 | 2/2 |
| Homepage/browser regression | 17/17 | 17/17 |
| PPTX structural checks | 144/144 | 144/144 |
| Client production build | Passed | Passed |
| Stage I real-backend browser workflow | — | 1/1 |
| Stage H real-backend export race on Stage I | — | 1/1 |

OOXML validation covered native text and shapes, native charts and embedded Excel workbooks, tables, supported raster images, notes, citations, slide order and theme/layout packaging. The live workflow confirmed saved versions after manual edits, fix, accepted refinement, undo, redo, restore and source changes. Separately, desktop Microsoft PowerPoint **16.0.20326.20318** opened the six-slide and 24-slide live files normally, without a repair prompt. Both ran in slideshow mode; ten sampled native renders showed the expected title placement, text, source footers, chart, table, picture and theme without obvious clipping or missing elements. The sample used installed Georgia, Calibri, Tahoma and Trebuchet MS. A native title and native table cell were edited in memory on a disposable copy. Browser and Office samples shared the data and visual placement; native chart axes/gridlines, table spacing and numeric alignment differ. This is not visual coverage across all slide/asset combinations, platforms or Office builds.

## Phase 8 and Phase 9 readiness

**Phase 8 — Advanced Presentation Design and Theme Engine.** Extend the typed theme resolver in `pptxTheme.js`, the 15 layout handlers and native element builders in `pptxRenderer.js`, and the normalized shared layout/preview helpers. The current file uses a single 16:9 layout and does not assign slide masters per composition. Introduce versioned theme/layout semantics with deterministic fallbacks and migration tests for saved decks and checkpoints; a new visual definition needs to participate in export fingerprints and quality parity. Typography/font availability, diagram/infographic native shapes, advanced chart/workbook support, and source/asset placement require matched browser and Office fixtures. AI theme/layout suggestions should select validated IDs and constraints; they should not issue raw shapes, file references or unreviewed plan writes.

**Phase 9 — Native PowerPoint Animations and Transitions.** `pptxRenderer.js` owns slide order, element emission and package generation. Evaluate the exact PptxGenJS version and supported OOXML for transitions and `<p:timing>` before choosing a serializer. Current slide numbers are ordinal and shape identifiers are generated during PPTX emission; stable persisted slide/element identities and a deterministic editor-to-PPTX ID map are prerequisites for editable object-targeted animation. Define versioned presets, times, trigger order, and playback limits separated from the canvas, then test a browser slideshow preview and Office open/edit/save/slideshow parity. Existing decks/checkpoints need a no-animation default. Neither animated browser effects nor package validation alone prove native slideshow support.

## Remaining production gates

Run authorized real-provider planning, critique and refinement against representative sources; expand desktop compatibility checks to other supported Office versions, fonts and edge layouts; verify deployment security, credentials, indexing, storage permissions and real S3 behavior; and run sustained load, backup/restore and multi-worker fault tests in a production-like environment. Current release status is local integration verified, awaiting Stage I review. Phase 8 is the next planned development phase after approval.
