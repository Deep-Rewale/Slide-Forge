# Phase 7 audit — Presentation Quality & Intelligent Refinement

**Stages A–D implemented.** Stage A is the audit, Stage B the deterministic engine, Stage C the authenticated API and jobs, and Stage D the workspace Quality inspector. This document does not supersede the [Phase 6 production release gates](PHASE_6_RELEASE_GATE.md).

## Current architecture and reuse points

| Area | Existing implementation and Phase 7 implication |
| --- | --- |
| Canonical plan and slide schema | [`presentationPlanSchema.js`](../server/src/services/ai/schemas/presentationPlanSchema.js) validates the AI-generated plan, with controlled slide types, content, notes and citation pairs. [`planEditingSchemas.js`](../server/src/validators/planEditingSchemas.js) extends it with editable chart/table data and normalized `textPlacement`. [`pptxRenderer.js`](../server/src/services/presentation/pptx/pptxRenderer.js) validates the extended render shape. The optional [`Slide`](../server/src/models/Slide.js) collection is not the live editor or exporter’s source of truth; quality should read the ordered `Presentation.plan.slides`. |
| Editor and autosave | [`PresentationWorkspacePage.jsx`](../client/src/pages/PresentationWorkspacePage.jsx) owns selection and panel state. [`usePlanEditor.js`](../client/src/hooks/usePlanEditor.js) owns the draft `{ plan, theme }`, serialized saves, and the dirty flag. [`editorState.js`](../client/src/components/presentation/editorState.js) supplies `replaceSlide`, slide renumbering, grouping and bounded undo/redo. Use one existing `edit()` transaction per confirmed fix or proposal. Reports, job states, and proposed changes do not belong in editor history. |
| Slide regeneration | The existing [`/:presentationId/slides/:slideNumber/regenerate`](../server/src/routes/presentationRoutes.js) returns a validated proposal without saving; [`workspaceService.js`](../server/src/services/presentation/workspaceService.js) builds a bounded citation catalog and validates returned references. The workspace currently applies that response to the draft immediately and offers Undo afterward. For Phase 7, put an explicit Current/Suggested confirmation before application, including for the existing in-editor AI action, while preserving its API and existing regeneration capability. |
| Layout, theme and rendering | [`previewLayout.js`](../client/src/components/presentation/previewLayout.js) and PptxGenJS use shared `pptxLayoutEngine`, `pptxTheme`, fitting helpers and `planEditing` geometry but have different rendering dispatch and text engines. The renderer produces versioned warnings and chart/table/image metadata before packaging. Reuse measurements and layout primitives; do not parse raw OOXML, run a PPTX render for every review, or treat browser CSS as export truth. |
| Charts, tables and sources | [`pptxData.js`](../server/src/services/presentation/pptx/pptxData.js) derives data grids when no edits are stored. Chart derivation can cap categories and discard unsuitable series; table rendering can split columns or truncate rows. The editor's [`slide-assets`](../server/src/services/presentation/workspaceService.js) route returns bounded, owner-scoped assets. Distinguish the source grid from the plotted/rendered subset. Reuse server-side projected data loading and [`citations.js`](../server/src/services/ai/citations.js); do not call the per-slide asset endpoint once per slide or load image bytes just for review. |
| Authorization, versioning and export | [`presentationRoutes.js`](../server/src/routes/presentationRoutes.js) authenticates every request; [`presentationService.js`](../server/src/services/presentationService.js) scopes presentations through the owning project and returns `404` for foreign IDs. Editor plan/theme saves and full regeneration advance `planVersion`; absent legacy versions read as `0`. Legacy brief-only patches can change top-level metadata without advancing that version. [`useWorkspaceExport.js`](../client/src/hooks/useWorkspaceExport.js) saves first and downloads only the matching artifact. Keep that contract and the Phase 4 API compatible. |
| Durable jobs and providers | [`durableWork.js`](../server/src/services/durableWork.js) already implements Mongo-backed claims, leases, tokens, retry bounds and restart polling. Planning and rendering share `Presentation.work` and presentation status, so quality critique cannot reuse that slot directly without conflicting with exports and edits. [`aiProvider.js`](../server/src/services/ai/aiProvider.js) and [`completeStructured`](../server/src/services/ai/aiService.js) provide provider selection, deadlines, structured parsing, Zod validation and bounded repair. Keep the existing planning limiter for new AI work and the API limiter for reads and deterministic analysis. |

**Smallest extension:** Add a deterministic analyzer over a saved plan and bounded asset/measurement facts, then a separate review panel and opt-in critique. Persist the latest report alongside the existing presentation and apply changes through the existing editor and versioned save. No new collection, renderer, message broker, provider, or client state library is needed.

## Proposed quality model and schema changes

- **`PresentationQualityReport`**: `presentationId`, `presentationVersion`, `rulesVersion`, `createdAt`, `overallScore`, `categories`, `slides`, deck-level `issues`, `summary`, and rule coverage. Slide entries contain `slideNumber` and issues; deck-wide findings use `slideNumber: null`. Keep AI critique separate from deterministic scores and counts.
- **`QualityIssue`**: `id`, `severity` (`info`, `warning`, `critical`), `category`, `slideNumber`, `title`, `description`, `recommendation`, `issueType`, `autoFixable`, and typed `evidence`. Derive IDs from the rule and stable location within the analyzed revision; do not use AI-generated IDs. Evidence records measurements, thresholds and related slide/element roles, such as `bulletCount: 10, renderLimit: 8`. Do not store raw source excerpts as evidence. Use an explicit bounded `fixKind` and field only for supported fixes.
- **Scoring proposal:** Start each applicable category at 100; deduct 2/8/20 for info/warning/critical, clamp at 0, and round the equally weighted mean of applicable categories. This is a versioned heuristic for prioritization. Deduplicate a rule finding for the same subject before scoring and calculate counts before truncating details. Distinguish **not applicable** (for example, no data visuals) from **not measured** (for example, unavailable source metadata). Report incomplete coverage rather than silently giving unmeasured checks a clean result. No issue, score or coverage threshold blocks export.
- **`QualityCritique`**: bounded summary and prioritized recommendations, each tied to a valid slide number or a deck-level narrative concern, with an operation enum and rationale. No score, coordinates, file/database identifiers, or executable instructions.
- **`RefinementRequest` / `RefinementProposal`**: saved `planVersion`, slide number, allowed operation, and strict operation-specific prose fields. A notes-only response can change only `speakerNotes`; a title-only response can change only the title. Suggest a layout using a controlled recommendation, never arbitrary placement or a silent slide-type change. The server merges permitted fields into a copy and validates the result against the existing plan/editor/render schemas.
- **Persistence**: optional `quality` metadata/report and independent `qualityWork` on `Presentation`, bounded to the latest review and a compact request status. Add only the job query index needed for polling. Extend the durable job helper narrowly to select a job path and avoid changing the presentation's `updatedAt` on background quality writes: Phase 5 mutators use that timestamp for concurrency checks. Install any production index using the existing explicit `db:indexes` procedure. No `PresentationPlan` or `Slide` migration is proposed; older records start with no quality report.

## Proposed deterministic rules

| Category | Initial rules and evidence |
| --- | --- |
| Content | Detect visually empty slides (notes alone do not count), blank titles, text/bullet budgets, and long or repeated bullets. Evidence: present fields, character and bullet counts, fitting result, or matching slide/point numbers. A visually valid chart, table, or image can supply content even without prose. |
| Structure | Check title-first and, for substantive narrative decks, a closing slide or takeaway. Flag textually repeated slides, long runs of similar layouts, and missing introduction/context before data. Keep narrative findings separately filterable in the UI. Use normalized text/signatures for repetition; low token overlap between adjacent slides, unmatched agenda items or repeated section dividers are review signals, not proof of incoherence. Skip conclusion/agenda expectations for short or appendix-only decks. |
| Readability | Estimate overflow and too-small/oversized text from the same fit rules and role-specific font ranges. Report estimated lines, available height, point size or version-matched renderer warning. A valid hero title or a dense data slide should not be compared with normal body copy. |
| Visual balance | Check non-finite/negative sizes and out-of-bounds effective boxes, occupied area and unusually dense or unused regions. Inspect raw overrides as well as resolved boxes: `constrainBox` already clamps editor-saved overrides, so a clamped legacy box is not an off-slide export. Test overlap between meaningful content boxes only; ignore backplates, intentionally nested content, rules, and other decorative elements. Record roles, normalized rectangles and overlap or occupancy ratios. Use layout-specific baselines for minimalist or title slides. |
| Consistency | Compare resolved title/body font sizes, margins, spacing and footer anchors among comparable templates and roles. Record measured values, tolerance and peers. Global theme is already authoritative: flag an invalid/legacy theme fallback or genuine run divergence, never invent per-slide theme values. |
| Data visualization | Compare chart requests, edited values, source-derived values and visible renderer limits. Check missing labels/series, non-finite values, mismatched lengths, too many categories, pie/doughnut with negative or no positive values, and scatter without enough valid paired numerical points. Check table headers, rows, columns and estimated fit/readable font size. Evidence: counts, label indices, limits, paired-point counts or the effective fallback. Missing source metadata is not the same as a confirmed missing chart. |
| Completeness | Flag missing required media, missing takeaways on data slides, and missing optional notes where presentation delivery would benefit. Flag unsupported/invalid fields encountered in legacy data without repairing them during read. Use source/reference counts and known asset availability; a citation's existence does not establish factual correctness. |

For measurement, start with a pure adapter around the existing shared layout/fitting/data helpers. Extract only common pure layout facts needed by browser and server; avoid copying the renderer's per-layout implementation or introducing a second renderer. Version-matched export warnings can corroborate estimates but cannot replace a pre-export check. Defer exact desktop clipping to focused fixture QA.

## Proposed API and revision behavior

Routes are relative to `/api/presentations/:presentationId`, use existing request validation and owner authorization, and return no storage paths or provider secrets.

| Method and path | Behavior |
| --- | --- |
| `POST /quality/analyze` | Requires the saved `planVersion`. Returns a bounded deterministic report; reuses the same current report for identical inputs. Does not spend AI tokens and does not require a PPTX. Reject mismatched versions with `409`. |
| `GET /quality` | Returns a small envelope with current version, `not_analyzed` / `current` / `stale`, report if available, and separate critique activity. A stale report is never exposed as a current score or actionable fix list. |
| `POST /quality/critique` | Explicit “Improve Presentation” request for the saved version. Claims one critique slot per version/input, returns `202` when queued, and returns existing work/results on repeat. A failed critique leaves the deterministic report usable. Status is read through `GET /quality`. |
| `POST /slides/:slideNumber/refine` | One owner-scoped, bounded proposal for a controlled prose/notes operation. Rechecks the revision after the call. Does not persist or enqueue a deck-wide rewrite. The existing `/regenerate` API remains available. |

Save before explicit analysis/proposal requests. Tie report validity to `planVersion` plus private fingerprints for the rules/effective limits, any legacy brief fields actually analyzed, and any source revisions used to derive its facts. Reprocessing or deleting a source can otherwise change the answer without advancing the plan version. Use bounded metadata projections for freshness; don't reread source content during idle polling. Write reports/proposals only for the intended snapshot, fence job completion by claim token, and discard superseded results. Compare `dirty` locally as well as the server revision: unsaved edits and edits during a request invalidate actionable results immediately. With no report or a stale report, export remains available.

## Editor and AI boundary

- Add **Quality** to the existing properties panel and toolbar, with a clear score/state, severity/category counts, narrative findings, evidence and a compact issue list. Navigate using the existing slide selector by validated ordinal; disable stale navigation/fixes because slides may have been reordered. Reuse the existing mobile panel, focus/keyboard behavior and live status notices. Stop polling once the critique leaves a running state.
- Begin safe fixes with a single explicitly selected text override: clamp an invalid saved override or reset an overlapping override to its template default only if remeasurement confirms the repair and no new collision. Preserve alignment when clamping and all unrelated fields, notes, data, citations and placements. Preview or describe the change and apply one undoable edit. Current plans do not expose per-element font size or footer placement: those findings stay manual unless a later approved design justifies a schema change. Never trim, reorder or rewrite prose as a deterministic fix.
- Send a bounded projection of titles, types, body/bullets, useful notes, data summaries and opaque citation markers; no binaries, credentials, paths, arbitrary frontend state, or raw database IDs. Prioritize representative slides and flag omitted coverage. Store validated advice and safe diagnostics only; do not log prompts or outputs. An attack string in slide text remains untrusted data. A model may still respond incorrectly, so enforce strict Zod shapes, slide bounds and an allowlist of operations server-side. There is no execution path from a model response to code, API calls, storage, or authorization.
- Presentation-level critique yields a prioritized list, never bulk edits. For slide-level actions and notes, show Current/Suggested with Apply/Cancel. Bind apply to the expected presentation, revision and original slide; reject stale or changed drafts. Preserve the original server-verified citations, slide type, chart/table data and overrides unless a user explicitly makes a supported manual change. Flag attribution uncertainty when a rewrite changes the claim or cannot confidently carry its attribution; a retained reference is not proof that new wording is supported. Undo, redo and autosave use the existing editor path.
- At export, show an advisory before invoking the existing export hook when a **current** report has critical issues: **Review issues** or **Export anyway**. Mark unreviewed or stale state clearly without showing a stale count as current, requiring reanalysis, or changing the versioned PPTX download guard.

## Risks, verification and approval boundary

| Risk | Verification before Phase 7 completion |
| --- | --- |
| Heuristics misclassify layouts, duplicates or narrative shifts | Test positive and negative fixtures across themes and layouts, distinguish measured data from estimates, and document thresholds and limitations in `docs/QUALITY_ENGINE.md`. |
| Job races, retries, unnecessary calls or payload growth | Test concurrent same-version requests, stale writes, lease recovery and newer saves during a job. Benchmark representative and 60-slide plans separately for analysis time, report size and editor responsiveness. Bound source reads, report/critique items and provider calls; do not analyze on keystrokes or automatically bill on export. |
| Proposals bypass schema, citation or authorization checks | Test valid/malformed responses, rejection, retries, timeout, provider errors, and injection-like document text. Test cross-owner and out-of-range access, unsupported fields, and stale applies. Document the boundary in `docs/AI_REFINEMENT.md`. |
| Editor or export regression | Test guarded issue navigation, safe fix/undo/redo, apply/cancel, source preservation, revision staleness and reload persistence. Run the existing `npm run smoke`, `npm run test:phase6`, `npm run verify:pptx`, and root `npm run build`, plus the new Phase 7 tests and a focused browser/PPTX check. |

Stage A changed only this audit. No implementation tests, new performance measurements, endpoints, schemas or UI were added in this stage. **Stop here for audit review and approval before Stage B.**

---

# Stage B — deterministic quality engine (implemented)

Stage B delivered the analyzer, report schema, freshness utility, and minimum persistence/service foundation only. No AI critique, no Quality UI, no refinement endpoints, no score. Thresholds, rule catalog, evidence meanings and limitations are documented in [QUALITY_ENGINE.md](QUALITY_ENGINE.md).

## Implementation decisions

| Proposal above | Stage B decision |
| --- | --- |
| `PresentationQualityReport` with `overallScore`, `categories`, `slides`, per-slide issue arrays | **Simplified:** flat `findings[]` + aggregate `summary` (severity/category counts, `omitted`). No score and no per-slide rollup — scoring/coverage is deferred until the rule catalog has run on real decks, per the audit's own "start with counts before truncating details" guidance. |
| `rulesVersion` | Implemented as `analysisVersion` = `QUALITY_ANALYSIS_VERSION` (`1.0.0`), plus a render-limit suffix (`+table.<rows>.<cols>`) when deployment table limits differ from defaults, so a limits change invalidates stored reports. |
| `QualityIssue.fixKind` field | Deferred with fixes themselves; `autoFixable: false` is carried so the field shape is stable when safe fixes arrive. |
| Report includes plan copy / slide entries | Not stored — the report references `presentationVersion` only; the live plan remains the single source of truth. |
| Persistence on `Presentation` with independent `qualityWork` | Report only: `Presentation.qualityReport` (`Mixed`, `select: false`). No `qualityWork` (no jobs in Stage B) and therefore **no new index**; writes use `timestamps: false` and a fenced `_id + project + owner + plan + planVersion` filter so `updatedAt`, `planVersion`, `work`, status and generated PPTX fields are never touched. |
| Freshness via "private fingerprints for rules/effective limits … and any source revisions" | Reusable `isQualityReportFresh` comparing `presentationId + presentationVersion + sourceRevisions (fileId/documentId/processingRevision/updatedAt, order-insensitive) + analysisVersion`, fed by a `_id file processingRevision updatedAt` projection — no source content re-read for idle freshness checks. |
| `previewLayout` shared between browser and server | Moved to [`server/src/services/presentation/previewLayout.js`](../server/src/services/presentation/previewLayout.js); the client file is a one-line re-export and Vite `server.fs.allow` covers it. Table metrics come from an extracted `measureTable()` in [`tableElement.js`](../server/src/services/presentation/pptx/elements/tableElement.js) so checks use real render math. |
| API: `POST /quality/analyze`, `GET /quality`, critique, refine routes | **Not built in Stage B.** The service layer (`analyzeSavedPresentation`, `getQualityReportState`) exists and is tested; routes/controllers arrive with the stage that owns them (analyze/get will be the next surface). Analysis is never triggered by export. |
| Content checks read only saved plan/metadata | Confirmed: engine input is saved plan + visual style + projected document rows. Notes never satisfy visibility; image slides are only flagged when no eligible extracted image exists. |

## Verification

| Suite | Result |
| --- | --- |
| `npm run test:phase7` (new: engine + persistence, 9 tests) | 9 passed / 0 failed — content, structure, layout, consistency, table, chart, freshness, determinism, 60-slide benchmark, Mongo persistence drill |
| `npm run smoke` | 422 passed / 0 failed |
| `npm run test:phase6` | 16 passed / 0 failed |
| `npm run verify:pptx` | 144/144 inspection checks |
| root `npm run build` | Green (581 modules; entry 389.60 kB) |
| Benchmark (60-slide fixture, 5 measured runs) | median 8.7 ms, max 10.7 ms, 16,955-byte report |

## Stage B boundary

Stage B adds no endpoints, UI, AI calls, scores, or export behavior changes; export and `planVersion` semantics are unchanged (Phase 6 suites green). **Stop here for review before Stage C.**

---

# Stage C — authenticated quality API and jobs (implemented)

Stage C exposes the Stage B engine through three authenticated endpoints backed by the Phase 6 durable-work infrastructure. No AI critique, rewriting, auto-fix, score, or Quality UI was added; the engine itself was not rewritten.

## Architecture

| Concern | Decision |
| --- | --- |
| Endpoints | `POST /api/presentations/:presentationId/quality/analyze` (200 when a current report already exists, 202 when queued/processing), `GET .../quality` (state + report when current), `GET .../quality/status` (same state without the report payload — the cheap poll). Validated with the existing `presentationIdParamSchema` (`400` on a bad ID), authenticated by the JWT middleware (`401` otherwise), owner-scoped through `requireOwnedPresentation` (now exported from [`presentationService.js`](../server/src/services/presentationService.js)) so foreign/unknown IDs answer `404`, never `403`. Rate-limited by the existing global `apiRateLimiter`; no new limiter. |
| Job integration | `durableWork.js` gained an optional `field` (default `work`) so a second queue can claim `qualityWork.{availableAt,token,attempts}` on the same `Presentation` document — quality jobs never claim or release the planning/rendering `work` slot. `startQualityAnalysis` in [`qualityService.js`](../server/src/services/presentation/quality/qualityService.js) is the queue: `pending: qualityStatus ∈ {queued, processing}`, `started: processing`, `exhausted: failed` + user-safe interrupted message, `MAX_ATTEMPTS = 2` and backoff inherited from durableWork. Startup recovery of quality rows was added to the existing `recoverStalePlanning()` — no second recovery mechanism. |
| Job state on `Presentation` | `qualityStatus` (`none|queued|processing|complete|failed`), `qualityError` (user-safe), `qualityJob` (`{ identity, queuedAt }`), `qualityWork` (lease), plus index `{ qualityStatus: 1, 'qualityWork.availableAt': 1 }` installed by the existing `db:indexes` procedure. Writes use `timestamps: false` and touch only these fields plus `qualityReport` — plan, slides, `planVersion`, export/PPTX fields and editor state are never written (asserted by tests). |
| Dedupe | The same identity reuses one job slot. Retargeting atomically replaces the observed slot's identity and lease, queues the replacement with zero attempts, and invalidates the previous token. The update compares the observed job, status, and plan version. |
| Freshness and races | The worker verifies its inputs against the claimed identity, checks source revisions before writing, and checks `planVersion` on completion. Completion, failure (including lease release), and retry backoff require both the old claim token and identity, so after retargeting they match zero rows. Exhaustion checks the row's live due time and attempt count; startup recovery matches active rows with no lease. Neither cleanup can remove valid replacement work. Reads withhold stale reports. |
| Response contract | Envelope `data.quality`: `status` (queued/processing > current > failed > stale > not_analyzed), `presentationId`, `presentationVersion`, `analysisVersion`, `reportStatus`, `report` (current only), `staleSince`, `job { status, queuedAt, error, retryable }`, `reanalysisAvailable`, `deduplicated` (POST). No Mongo fields, storage paths, or raw source content. Failures return fixed application messages only. |
| Out of scope | No re-parse of files, no AI call, no PPTX render, no export gating, no score. Analysis runs only in the background job, never inside an HTTP request. |

## Verification

| Suite | Result |
| --- | --- |
| `npm run test:phase7` (engine, persistence, API, jobs) | 30 passed / 0 failed / 0 skipped |
| `npm run smoke` | 422 passed / 0 failed |
| `npm run test:phase6` | 16 passed / 0 failed |
| `npm run verify:pptx` | 144/144 inspection checks |
| root `npm run build` | Green (entry 389.60 kB) |
| 60-slide fixture in concurrency verification run | median 5.9 ms, max 6.3 ms, 16,955-byte report |

New tests: `phase7-api.test.mjs` (auth `401`, cross-user `404` on all three routes, invalid ID `400`, planless `422`, background analyze → poll-to-current, report shape, single-job dedupe + concurrent double-POST, retarget on plan-version bump, source-reprocessing staleness + reanalysis, response leak scan, untouched export/plan fields) and `phase7-jobs.test.mjs` (queued/processing states without recomputation, full lifecycle field diff, source retarget, plan-version race and mid-run source race discarding superseded results, safe failure + retry, exhausted attempts, restart recovery of queued/processing/lease-less rows, `recoverStalePlanning` quality branch). No existing test was weakened.

Concurrency review identified the original bug: changing the identity without replacing the lease let A's failure handler match and clear B's slot. The new tests pause A after its final source read, retarget on a plan change or on a source-only revision change, and verify zero matches for obsolete completion/failure writes. An injected persistence error verifies the retry fence, and a delayed exhaustion sweep verifies the live attempt check. B claims with a fresh token and completes as the only current report in each case.

## Stage C boundary

Stage C added the API and background jobs without changing the editor or export.

---

# Stage D — workspace Quality inspector

- **Quality** opens in the existing Properties sidebar. On narrow screens it uses the existing collapsible panel below the preview. The report shows counts by severity and category, slides checked, omitted findings, and filterable recommendations. **View slide** uses the existing slide selector and focuses the preview; on narrow screens it also closes the inspector.
- The panel displays not analyzed, queued/processing, current, stale, failed, and connection/loading states. A current report with zero findings explicitly describes the result of the deterministic checks. The inspector displays findings only when Stage C reports them current, the report matches the workspace’s saved plan version, and there are no unsaved edits.
- Analyze, rerun, and retry use the existing Stage C POST. Actions wait for the editor’s existing autosave or Save, and are disabled while work is active. The panel polls the existing status route for active jobs and reads the full report when they settle. Reopening the panel after a reload resumes from server state; requests from a closed inspector or replaced workspace version are discarded.
- Source-only changes are detected on the next server recheck: on opening, on window focus, or after up to about 30 seconds with the inspector open and visible. A newer saved version from a different session requires reloading the workspace. The existing report cap applies to the filtered list; summary counts include omitted findings.

| Stage D verification | Result |
| --- | --- |
| `npm run test:quality` from `client/` | 7 passed / 0 failed, including job refresh, interrupted requests, stale responses, filtering, keyboard slide navigation, autosave, undo/redo and narrow layout |
| Live browser against Stage C and local MongoDB | Desktop sidebar, current/stale styling, autosave and undo/redo verified; at 390 px a queued job survived reload, completed, and its finding focused the slide without horizontal overflow |
| `npm run test:phase7` from `server/` | 30 passed / 0 failed / 0 skipped |
| `npm run smoke` from `server/` | 422 passed / 0 failed |
| `npm run test:phase6` from `server/` | 16 passed / 0 failed / 0 skipped |
| `npm run verify:pptx` from `server/` | 144/144 OOXML inspection checks |
| Root `npm run build` | Passed |

Stage D only displays and navigates the existing report. It added no score, automatic fixes, critique, refinement, or export gating. See [Stage E](PHASE_7_STAGE_E.md) for the subsequent implementation and approval boundary.
