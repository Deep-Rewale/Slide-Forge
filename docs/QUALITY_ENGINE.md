# Presentation Quality Engine

Deterministic, non-AI analysis of a **saved** presentation plan. Same plan + same source revisions → byte-identical report. No file re-reads, no network, no provider calls, no PPTX render, and no export blocking.

This document is the threshold/evidence reference required by [PHASE_7_AUDIT.md](PHASE_7_AUDIT.md). Stage B built the engine and persistence; Stage C exposes it through the authenticated analyze/read API backed by the shared durable-work queue. Stage D displays the persisted report in the presentation workspace. [Stage E](PHASE_7_STAGE_E.md) adds explicit preview and apply endpoints for a bounded layout fix.

[Stage F](PHASE_7_STAGE_F.md) adds a separate, opt-in advisory AI critique. The deterministic rule catalog and report remain independent of that review.

[Stage G](PHASE_7_STAGE_G.md) lets users preview and explicitly accept a bounded, extractive headline proposal from an eligible critique. Only acceptance saves a new plan revision and queues deterministic reanalysis.

## Module map

| File | Responsibility |
| --- | --- |
| [`qualityRules.js`](../server/src/services/presentation/quality/qualityRules.js) | The only threshold table (`QUALITY_THRESHOLDS`), `QUALITY_ANALYSIS_VERSION`, severities, categories, and the 33-rule catalog (`category, severity, title, description, recommendation`). |
| [`qualityEngine.js`](../server/src/services/presentation/quality/qualityEngine.js) | Pure entry point `analyzePresentationQuality({...})` + `qualityAnalysisVersion(renderLimits)`. Normalizes the plan, measures slides, runs every check group, dedupes/caps/sorts findings, and parses its own output with the Zod schema. |
| [`qualityLayout.js`](../server/src/services/presentation/quality/qualityLayout.js) | `measureSlide` (shared `previewLayout`, saved overrides filtered through `EDITABLE_TEXT`), `checkSlideLayout` (bounds, overlap, small type, unused space), `checkLayoutConsistency` (cross-slide comparison of comparable roles). |
| [`qualityData.js`](../server/src/services/presentation/quality/qualityData.js) | `resolveQualityAssets` (bounded, cached chart/table/image derivation from already-loaded documents), `checkChart`, `checkTable` (via shared `measureTable`). |
| [`qualityFreshness.js`](../server/src/services/presentation/quality/qualityFreshness.js) | `sourceRevisionsFor(files, documents)`, the reusable `isQualityReportFresh(report, identity)` comparison, and `sameQualityIdentity(a, b)` (order-insensitive identity equality used to deduplicate queued jobs). |
| [`qualityService.js`](../server/src/services/presentation/quality/qualityService.js) | Service + job layer (Stage B and C): `analyzeSavedPresentation` (reuse-if-fresh, conflict- and token-fenced write), `getQualityReportState`, `requestQualityAnalysis` (enqueue/dedupe/retarget), `getQualityState` (API envelope), `runQualityAnalysis` (one job attempt) and `startQualityAnalysis` (the quality work queue). |
| [`qualitySchemas.js`](../server/src/validators/qualitySchemas.js) | Strict Zod schemas: `presentationQualityReportSchema`, `qualityFindingSchema`, `qualitySourceRevisionSchema`. |
| [`previewLayout.js`](../server/src/services/presentation/previewLayout.js) | Shared geometry, moved from `client/src/components/presentation/` so server analysis and browser preview use one implementation; the client file re-exports it and Vite `server.fs.allow` covers the path. |
| [`tableElement.js`](../server/src/services/presentation/pptx/elements/tableElement.js) | `measureTable()` extracted from rendering so table capacity/font checks use the real render math. |

## Report shape

`presentationQualityReportSchema` (strict — unknown keys are rejected):

- `presentationId`, `presentationVersion` (the plan version analyzed), `analysisVersion`
- `sourceRevisions[]`: `{ fileId, documentId, processingRevision, updatedAt }` — one row per saved `sourceFiles` entry; missing documents keep `null` revision fields so deletion invalidates the report
- `findings[]` (≤ 500 after capping), each: `id`, `severity`, `category`, `issueType`, `slideNumber` (`null` = deck-level), `title`, `description`, `recommendation`, `autoFixable` (a Stage E candidate; the preview still validates the full selection), `evidence` (record of numbers/short strings/booleans and bounded ≤ 60-item arrays — never raw source text)
- `summary`: `slideCount`, `total` (findings before capping), `omitted`, `severityCounts`, `categoryCounts` — counts are computed **before** truncation
- `createdAt` / `updatedAt` (injected clock; the engine is otherwise clock-free), `status: 'complete'`

Finding `id`s are deterministic: `issueType:slide-or-deck:occurrence` in emission order. Findings are sorted by severity (`critical > warning > info`), then slide number.

**No scores.** Stage B emits findings and summary counts only; scoring is deferred until categories/coverage are reviewed.

## Determinism

- Inputs are limited to: saved `plan`, `visualStyle`, `sourceFiles`, projected `DocumentContent` rows, render limits, and the injected `now`.
- All text is normalized (`normalizeText` → NFKC → lowercase collapse) before comparison, so whitespace/case variants dedupe identically.
- Chart/table derivation uses the same cached per-reference derivation as the renderer, so derived and edited data behave the same as export.
- The engine is a pure function: the persistence test asserts `deepEqual` between two runs, and the benchmark re-runs the same fixture 6× with identical output.

## Thresholds (`QUALITY_THRESHOLDS`)

| Key | Value | Meaning |
| --- | --- | --- |
| `bullets` | 8 | Max bullets per slide (reuses `GENERATION_LIMITS.maxBulletsPerSlide`) → `excessive-bullets` |
| `bulletWords` | 24 | Max words per bullet → `long-bullet`; also the prose threshold before unused-space checks |
| `slideWords` | 192 | Max visible words per slide (`8 × 24`) → `excessive-text` |
| `narrativeSlides` | 5 | Deck size at/above which a conclusion is expected → `missing-conclusion` |
| `sectionShare` | 1/3 | Max share of section-divider slides → `excessive-sections` |
| `consecutiveSlides` | 4 | Max run of the same content layout → `repeated-layout` |
| `overlap` | 0.2 | Min overlap share of the smaller content box → `element-overlap` |
| `boundsTolerance` | 0.001 | Slide-width slack before `element-exceeds-bounds` |
| `bodyFont` / `titleFont` / `tableFont` | 10 / 18 / 9 pt | Min fitted size → `small-text`, `small-table-text` |
| `chartCategories` | 12 | Source category budget → `excessive-chart-categories` (source count vs plotted count reported separately) |
| `comparableFontDelta` | 3 pt (`TYPE.body − TYPE.small`) | Fitted title/body size spread before `inconsistent-title-size` / `inconsistent-body-size` |
| `marginDelta` | 0.025 (slide-width share) | Title margin / footer anchor spread → `inconsistent-margins`, `inconsistent-footer` |
| `spacingDelta` | 0.04 (slide-height share) | Title→subtitle distance spread → `inconsistent-spacing` |
| `bodyAreaShare` | 0.5 | Manual body box using under half its template area while carrying prose → `excessive-empty-space` |
| `maxFindings` | 500 | Hard cap on stored findings; `summary.omitted` records the difference |

Table row/column limits come from live render limits (`env.generation.maxTableRowsPerSlide` / `maxTableColumnsPerSlide`, defaults 18/10). Stage E reports use `1.1.0`, with `+table.<rows>.<cols>` when the live limits differ, so old eligibility and deployment-level limit changes invalidate stored reports.

## Rules by category (33 total)

- **content** — `empty-slide` (notes alone never count; a real chart/table/image supplies content), `missing-title`, `excessive-bullets`, `repeated-bullets`
- **structure** — `missing-opening`, `missing-conclusion` (skipped for short decks and when a conclusion precedes appendices), `excessive-sections`, `repeated-layout`, `duplicate-slide` (normalized signature of title/subtitle/body/bullets/data; image-only slides are excluded because metadata cannot identify the rendered image)
- **readability** — `long-bullet`, `excessive-text`, `small-text`, `small-table-text`
- **layout** — `invalid-element-bounds` (raw saved override), `element-outside-bounds`, `element-exceeds-bounds` (checked on both the raw saved override and the resolved box), `element-overlap` (content roles only — decorations/backplates ignored), `excessive-empty-space`
- **consistency** — `inconsistent-title-size`, `inconsistent-body-size`, `inconsistent-margins`, `inconsistent-spacing`, `inconsistent-footer`; slides are grouped by comparable role signature (`layout`, subtitle presence, bullets, footer) so a hero title is never compared with body copy
- **data** — `missing-chart-data`, `empty-chart-series`, `invalid-chart-data` (shape/length mismatch, ring values, scatter paired-point count), `excessive-chart-categories`, `missing-chart-labels`, `empty-table`, `missing-table-headers`, `excessive-table-rows`, `excessive-table-columns`
- **completeness** — `missing-image` (only when no eligible extracted image exists in normalized sources — missing source metadata is *not* reported as missing media)

Every finding carries measured evidence: counts, indices, rectangles, point sizes, shares, and the threshold they were compared against.

## Freshness contract

A report is **current** only when all three match:

1. `presentationVersion` — the analyzed `Presentation.planVersion` (legacy documents without the field read as `0`)
2. `sourceRevisions` — set-comparison (order-insensitive) of every saved source's `processingRevision` and `updatedAt`, plus `documentId` (so a deleted-and-recreated source is stale). Built only from `_id file processingRevision updatedAt` projections — no source content is re-read while checking freshness.
3. `analysisVersion` — `QUALITY_ANALYSIS_VERSION`, or the render-limits variant above

`getQualityReportState(presentation)` returns `not_analyzed` (no report), `current` (report + identity verified), or `stale` (report **withheld** — a stale report is never exposed as actionable). A stored report that fails schema validation also reads as `stale`.

## Persistence

- Stored on `Presentation.qualityReport` (`Mixed`, `select: false`) — no new collection, no plan duplication.
- Writes use `updateOne` with a filter on `_id + project + owner + plan ≠ null + expected planVersion` (plus the job claim token when run from the queue) and `timestamps: false`, so a quality write never bumps `updatedAt` (Phase 5 concurrency) or `planVersion`, never touches `work`/status/generated PPTX fields, and a concurrent save makes the write miss → `409 Conflict`.
- The engine re-verifies freshness immediately before persisting; if a source was reprocessed mid-analysis, the write is refused with `409` rather than storing a superseded report.
- Analysis reuses an existing fresh report instead of recomputing (identical inputs are not re-billed).
- Job state lives on `Presentation.qualityStatus` / `qualityError` / `qualityJob` / `qualityWork`; the Stage C index `{ qualityStatus: 1, 'qualityWork.availableAt': 1 }` supports the queue claim and is installed through the existing `db:indexes` procedure.

## Stage C — API lifecycle

All routes require a session (JWT cookie) and are scoped to the owning user; a foreign or unknown presentation ID is always `404` (never `403`), an invalid ObjectId is `400`, and an unauthenticated request is `401`. They live under `/api/presentations/:presentationId` in [`presentationRoutes.js`](../server/src/routes/presentationRoutes.js) and share the global `apiRateLimiter` — no new limiter.

| Method and path | Behavior |
| --- | --- |
| `POST /quality/analyze` | Saves must exist first (`422` when `plan` is empty). If a **current** report already matches the identity → `200` with the report (`deduplicated: true`). Otherwise queues one job and answers `202` with `status: queued` (or `processing`/`deduplicated: true` when a job for this presentation is already active). |
| `GET /quality` | Full state: job lifecycle + freshness + the report **only when current**. |
| `GET /quality/status` | The same state without the report payload — the cheap poll while queued/processing. |

The envelope (inside `data.quality`) is: `status`, `presentationId`, `presentationVersion`, `analysisVersion`, `reportStatus` (`none|stale|current`), `report` (current only, else `null`), `staleSince` (when a stored report stopped being current), `job { status, queuedAt, error, retryable }`, `reanalysisAvailable`, and `deduplicated` (POST only). Envelope `status` priority: `queued`/`processing` → `current` → `failed` → `stale` → `not_analyzed`. It contains no Mongo fields, storage paths, or raw source content. `POST` is `200` for an already-current report and `202` for queued/processing.

Analysis itself never runs inside the HTTP request: the request only records intent and the queue performs the work, so a request never spends AI tokens, re-parses files, or renders a PPTX.

## Stage C — job states and queue

One durable job slot per presentation, on the Phase 6 [`durableWork.js`](../server/src/services/durableWork.js) infrastructure (Mongo claims, lease, token, bounded retry, restart polling — no Redis/BullMQ). The queue uses a dedicated lease path `qualityWork` via durableWork's `field` option, so quality jobs never claim or release the shared planning/rendering `work` slot.

```
(none) --POST--> queued --claim--> processing --commit--> complete
                    |                  |  \-- expected conflict (superseded) --> failed
                    |                  \-- unexpected error --> retry (backoff) --> failed (exhausted)
                    \-- restart with no lease --> failed (startup recovery)
```

- `qualityStatus`: `none | queued | processing | complete | failed`; `qualityJob` keeps `{ identity, queuedAt }`; `qualityWork` is the lease (`availableAt`, `token`, `attempts`).
- Claims match active, due work with fewer than two attempts and assign a fresh token. The exhaustion sweep fails and clears only rows that are still active, due, and at or above two attempts when MongoDB applies the update. A replacement job starts at zero attempts, so an earlier sweep cannot exhaust it.
- Restart recovery: rows still `queued`/`processing` **with** a lease are re-claimed by the queue once the lease expires; rows without a lease are failed by `recoverStalePlanning()` at startup.
- Every state transition uses `timestamps: false`, and only quality fields are ever written — plan, slides, `planVersion`, PPTX/export fields and editor state are untouched (asserted by tests).

## Stage C — freshness, dedupe and races

- **Dedupe and retarget:** a repeat POST for the **same identity** (`presentationId + presentationVersion + sourceRevisions + analysisVersion`) reuses the job. A changed identity atomically replaces the active slot's identity and lease, keeping its original `queuedAt` and setting `queued` with zero attempts and no token. A replacement for a running or retrying job is due immediately; an unclaimed queued job keeps its scheduled availability. The update compares the observed job, status, and plan version so a concurrent change causes a re-read.
- **Freshness at start and persist:** the worker checks that its saved plan and projected source revisions match the claimed identity. It re-reads the source revisions before writing, and the completion update also checks the plan version. Source revisions live in a separate collection; if a source changes after this final read without a retarget, subsequent reads still withhold the old report as stale.
- **Worker writes:** completion, expected failure, and retry backoff all require the claim token and job identity. Completion and expected failure release the lease in the same fenced update. After retargeting from A to B, all of A's writes match zero rows, even for a source-only change after A's final revision check. B can be claimed with a new token and finish with its own report and retry budget.

## Stage C — failure and retry

- Expected outcomes (identity superseded, plan gone/empty) are recorded on the job: `qualityStatus: failed` + a bounded user-safe message (`The presentation changed during analysis…`, `The source content changed…`, `This presentation has no saved plan to review.`).
- Unexpected errors propagate to durableWork: retry with exponential backoff up to `MAX_ATTEMPTS = 2`, then `failed` with `Quality analysis was interrupted. Request analysis again to retry.`
- `job.error` is only exposed when the job failed, is always a fixed application message (no stack traces, paths, provider text, or secrets), and `job.retryable` tells the client a new POST is allowed. A failed job never blocks a later analyze request.
- A stale or missing report never blocks export. Stage C analysis and report reads never mutate plan/export state; only the confirmed [Stage E apply operation](PHASE_7_STAGE_E.md) makes a revisioned edit.

## Performance

Benchmark (in `phase7-engine.test.mjs`): 60-slide fixture built from the full mixed-type plan, 5 measured runs after one warm-up — **median 8.7 ms, max 10.7 ms**, report size **16,955 bytes** (JSON). Regression budget asserted at < 1000 ms median, i.e. ~100× headroom. Source reads are a single bounded projection query per analyze/freshness call.

## Tests

```bash
cd server
$env:MONGOMS_SYSTEM_BINARY=(Resolve-Path '.mongodb/bin/mongod.exe').Path   # Windows
npm run test:phase7     # 30/30 — phase7-engine + phase7-persistence + phase7-api + phase7-jobs
```

Coverage: content/density/structure rules with positive *and* negative fixtures (short decks, conclusions before appendices, real layout variance produce no false positives), raw-vs-resolved bounds, overlap, consistency groups, table capacity/type size following real render geometry (plus non-default render limits), chart checks, the freshness matrix (plan version, revision bump, `updatedAt` change, source deletion, analysis-version change, order-insensitive source sets), determinism (`deepEqual` repeat run), the 60-slide benchmark, and a Mongo-memory persistence drill asserting export state (`updatedAt`, `generatedFilePath`, `generatedPlanVersion`) is untouched.

Stage C coverage: `phase7-api.test.mjs` (authenticated analyze/GET/status, `401` without a session, `404` cross-user on all three routes, `400` invalid ID, `422` planless, poll-to-current, single-job dedupe + concurrent double-POST, retarget on a plan-version bump, staleness after source reprocessing with reanalysis restoring current, a response leak scan for paths/credentials/source text, and an assertion that plan/version/export fields are untouched) and `phase7-jobs.test.mjs` (queued/processing observability without recomputation, the complete lifecycle with a field-allowlist diff, source-retarget of a waiting job, plan-version and mid-run source races discarding the superseded report, safe failure + retry, exhausted attempts failing without a third run, restart recovery of queued/processing jobs and lease-less rows, and `recoverStalePlanning` covering quality rows).

Retarget regressions pause a claimed worker before its write, replace its job after a plan or source-only change, and verify the obsolete completion, failure, and retry writes cannot change B's queued work, active lease, or completed report. A separate race pauses the exhaustion sweep and verifies it cannot fail a replacement job.

## Stage D — workspace Quality panel

Open **Quality** in the workspace toolbar. The inspector shows **Not analyzed**, **Analysis in progress** (queued or processing), **Current**, **Stale**, or **Analysis failed**, with separate loading and request-error messages. A current report includes the persisted totals, severity and category counts, slides checked, omitted count, and findings. Filter the listed findings by severity or category. **View slide** selects and focuses the matching slide in the existing editor. Reports with zero findings say that the deterministic checks found no issues.

Use **Analyze presentation**, **Rerun analysis**, or **Retry analysis** after the editor has saved. The inspector reads the Stage C report on open, checks active jobs through the status endpoint, then fetches the full report when the job settles. Reopening after a reload reads the persisted job and resumes polling as needed. If a POST response is lost, the inspector checks server state before allowing another request.

Stage C decides freshness against the saved plan and source revisions. The client additionally hides findings and slide actions during unsaved edits, for a mismatched saved plan version, or when the status cannot be checked. Reopening, refocusing, and the visible inspector’s 30-second idle refresh detect source-only changes. There is no live source-change notification, and a saved version changed by another session requires a workspace reload. Filters apply only to stored findings; report totals still include omissions.

Browser regression suite from `client/`:

```sh
npx playwright install chromium --only-shell
npm run test:quality
```

## Limitations

- Heuristics, not rendering truth: overflow and type sizes are **estimates** from the shared preview/fit math. Exact desktop clipping still needs focused fixture QA (per Stage A).
- Duplicate detection cannot identify image-only slides from metadata.
- Findings are capped at 500; `summary.total`/`omitted` report the uncapped count.
- No scores, no coverage/not-measured accounting, no AI critique, and no refinement proposals. The workspace inspector displays the persisted report; analysis still runs in the background.
- Eligibility does not authorize an edit. Stage E requires a fresh preview and explicit confirmation.
- Freshness compares revisions, not content: a source reprocessed with identical content still marks the report stale (safe, conservative direction).
