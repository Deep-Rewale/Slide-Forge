# Phase 7, Stage E — Safe automatic quality fixes

Stage E adds a confirmed, deterministic position correction to the existing Quality inspector. The application layout, homepage, provider configuration, and existing AI actions retain their current behavior. This stage does not begin Stage F.

## Regression audit

The audit covered [Stages A–D](PHASE_7_AUDIT.md), the [quality report and rule catalog](QUALITY_ENGINE.md), freshness and durable claims, the plan/editor schemas, `usePlanEditor` history and autosave, normalized placement, and the shared preview/PPTX geometry and text fitting. Authorization, versioned saves, source freshness and worker fencing were intact. Before editing, Phase 7 passed 30/30, Phase 6 passed 16/16, editor/Quality passed 8/8, and the backend smoke suite passed 422/422. The initial parallel homepage run passed 16/17; the gallery pointer test timed out once and passed when rerun alone. No reproducible modernization regression required a UI change.

## Rule classification

There are **33** deterministic rules in the catalog. None is unconditionally safe. **Conditional** means Stage E calculates a candidate and checks its safety before approval. **Manual** means the owner must make the choice or solve the underlying source/layout problem. **Future AI-assisted** means a later stage could propose text or structural changes for review; the current inspector still only offers recommendations for these findings.

| Rule ID | Classification | Reason |
|---|---|---|
| `empty-slide` | Manual | A blank slide may be intentional, and removing it or inventing content is unsafe. |
| `missing-title` | Future AI-assisted | A useful title needs semantic context; a placeholder just masks the issue. |
| `excessive-bullets` | Future AI-assisted | Choosing what to keep, split or move to notes changes how facts are presented. |
| `long-bullet` | Future AI-assisted | Shortening must preserve intent, numbers and citations. |
| `excessive-text` | Future AI-assisted | Which prose is essential depends on context and audience. |
| `repeated-bullets` | Manual | Repeated wording may be deliberate and removal would delete user content. |
| `duplicate-slide` | Manual | Intentional recap, presentation timing or notes may distinguish apparent duplicates. |
| `missing-opening` | Future AI-assisted | Adding or rearranging an opening is a narrative decision. |
| `missing-conclusion` | Future AI-assisted | A conclusion must synthesize supported takeaways. |
| `excessive-sections` | Manual | Section boundaries reflect the owner’s intended structure. |
| `repeated-layout` | Manual | Repetition can be intentional; changing layouts can hide or reposition content. |
| `element-outside-bounds` | Manual | The rule may describe renderer geometry or a legacy placement that the current editor cannot restore exactly on Undo. |
| `element-exceeds-bounds` | Manual | A raw legacy box may already be clamped in preview/export; shrinking or rewriting the saved box is not a lossless, round-trippable fix. |
| `invalid-element-bounds` | Manual | Corrupt coordinates provide no reliable intended position and may not round-trip through editor saves. |
| `element-overlap` | Conditional | One uniquely identified, explicitly positioned text box on an ordinary text slide may translate to a safe template anchor. Ambiguous, crowded or incompatible cases remain manual. |
| `small-text` | Manual | There is no stored point-size override; enlarging a box can change layout or cause another collision. |
| `excessive-empty-space` | Manual | A compact box may be intentional; using more area could alter hierarchy and spacing. |
| `inconsistent-title-size` | Manual | Changes may reflect legitimate title length and available space, with no local font-size control. |
| `inconsistent-body-size` | Manual | Comparable layouts do not guarantee interchangeable body copy or fitted sizes. |
| `inconsistent-footer` | Manual | The source footer is renderer-owned and has no safe editable placement field. |
| `inconsistent-margins` | Manual | A deviation from peers is not proof that an authored position is wrong. |
| `inconsistent-spacing` | Manual | The reference distance is a heuristic; moving a box could erase intentional spacing. |
| `empty-table` | Manual | The correct source grid or cells must come from the owner. |
| `missing-table-headers` | Manual | An inferred header could mislabel data. |
| `excessive-table-rows` | Manual | Selecting or summarizing rows changes the information shown. |
| `excessive-table-columns` | Manual | Picking displayed columns can obscure material context. |
| `small-table-text` | Manual | A safe fix would require layout or data presentation choices; the table fitter is renderer-owned. |
| `missing-chart-data` | Manual | The owner must select a verified numeric grid or another layout. |
| `empty-chart-series` | Manual | Filling or removing a series would change chart data. |
| `invalid-chart-data` | Manual | Correct labels, values or chart type cannot be inferred safely from malformed data. |
| `excessive-chart-categories` | Manual | Filtering or grouping would change the meaning or scope of the plot. |
| `missing-chart-labels` | Manual | Guessing labels can misrepresent a category or series. |
| `missing-image` | Manual | The correct image must be supplied or selected; no media is fabricated or substituted. |

## Supported operation and invariants

`move-text-to-template` proposes a change to **only `x` and `y`** in an existing `textPlacement.title`, `textPlacement.subtitle`, or `textPlacement.bodyContent` entry on a `text` slide. Both overlapping roles must be unique and exactly one must have an explicit override. The move uses that role’s default anchor, constrained by the existing editable slide bounds. It retains width, height, alignment and the override itself. No font shrinking, resizing, template switching, formatting normalization, AI invocation, or content mutation is performed.

The engine checks each candidate and the combined geometry: selected overlaps must disappear, no intersection with other visible content or the accent may increase (including overlaps below the report threshold), and boxes must stay in bounds. Estimated browser and PPTX text must fit in full at or above the existing quality floors (18 pt for titles, 10 pt for other text). The full uncapped deterministic rules run against both plans, and an introduced finding rejects the selection, including a new cross-slide consistency finding. Plans must pass the editor and export schemas; placements must round-trip and legacy missing chart provenance or blank bullet entries that existing autosave cannot preserve are rejected. Validation does not save any schema-transformed copy.

Only targeted slide coordinates change; facts, numbers, chart/table cells and provenance, citations, notes, other placements and the selected theme are preserved. Duplicate IDs, multiple fixes targeting one element, and incompatible batches are rejected. The saved plan goes through the ordinary preview and native editable PPTX paths.

## HTTP contracts

Both endpoints are JWT-session routes relative to `/api/presentations/:presentationId`. Requests are strict and accept **1–8 unique** finding IDs. They use the standard JSON envelope and send `Cache-Control: private, no-store`.

| Endpoint | Body | Successful `data` |
|---|---|---|
| `POST /quality/fixes/preview` | `{ planVersion, reportUpdatedAt, findingIds }` | `{ preview }`: `presentationId`, `presentationVersion`, `analysisVersion`, `reportUpdatedAt`, `sourceRevisions[]`, `operations[]`, and `confirmationToken`. Read-only. |
| `POST /quality/fixes/apply` | Same selection and report binding, plus `{ confirmed: true, confirmationToken }` | `{ presentation, quality, appliedFindingIds }`: authoritative saved editor record, queued quality state with old report withheld, and selected IDs. |

Each preview operation identifies `findingId`, `ruleId`, `slideNumber`, `element` and `kind`, and shows normalized `current` and `proposed` placement, reason, expected improvement and limitations. `reportUpdatedAt` comes from `quality.report.updatedAt`, not the presentation’s edit timestamp. The token is a server HMAC scoped to the owner, exact report identity and operations. Apply recalculates the operations and checks the token; clients never send coordinates, update paths or patches to these endpoints. ID order is immaterial. A reissued preview against the same revision and selection is deterministic.

`400` means invalid input or lack of explicit confirmation; `401` means no session; `404` covers absent and foreign presentations; `409` means the saved plan/report/source, confirmation, or processing state no longer matches; `422` means a missing finding in a current report, an ineligible/unsafe batch, or an unsupported plan. Operational responses omit storage locations, raw source content and internal errors.

## Persistence and reanalysis

- `qualityFixEngine.js` is the pure operation planner; `qualityFixService.js` rechecks the reviewed identities, performs whole-plan schema/quality validation and handles persistence. `qualityFixSchemas.js` controls request and operation shapes. The existing Stage C service still owns quality reports and jobs.
- Sources are checked against normalized document IDs, extraction revisions and timestamps; referenced uploads must be processed and present. Stage E repeats that check immediately before saving. Normal extraction publication and deletion bump a private `Presentation.qualitySourceEpoch` before changing the referenced normalized document. The apply compare-and-set checks that epoch along with owner/project, plan version, edit timestamp, processing and quality status, and report identifiers. The original and revised plans are never partially persisted, including on standalone MongoDB.
- The same MongoDB write increments `planVersion`, retains the previous report only as stale, supersedes the previous export version, and sets a new queued identity and a clean `qualityWork` lease. The existing Stage C worker picks it up immediately or on the normal scheduler. Obsolete completion, failure and retry writes no longer match the lease token and job identity. Reanalysis failure leaves the applied fix saved; the existing retry action queues current inputs.
- Version `1.1.0` makes reports from before Stage E stale so they can be rerun for fix eligibility. Runtime source fencing applies to normal application writes. Direct database modifications outside the application are still detected on a subsequent revision read, but do not participate in the write fence.

## Editor behavior

Quality displays candidates only on a current report matching the clean workspace revision. Review a candidate individually or select up to eight and open a single confirmation dialog. The dialog compares current and proposed properties, reports the expected outcome, and supports cancellation and keyboard focus return. A candidate can be rejected at preview when the complete selection is unsafe. The editor locks during a confirmed request. Conflicts refresh Quality and keep the existing draft; if another session saved a newer plan, reopen/reload that saved revision before trying again. An interrupted response can leave a confirmed save on the server; the client rechecks the report instead of replaying the request.

A successful response installs the authoritative saved snapshot as **one** operation in the existing editor history. It does not trigger a second PATCH. Undo/redo use the normal autosave or explicit Save with version checks, and both invalidate the report. Automatic reanalysis runs after confirmed fixes; use the existing rerun action after an undo, redo or other manual edit. History is bounded and session-local; a reload retains the last saved layout but resets undo/redo. There is no automatic fallback to a different geometry operation.

## Verification

- `server/test/phase7-fix-engine.test.mjs`: deterministic and idempotent behavior, refusal for clipped/ambiguous/unsupported targets, strict proposals, unchanged content and native PPTX geometry, charts, tables, notes and citations.
- `server/test/phase7-fix-api.test.mjs`: real standalone MongoDB and authenticated API; preview is read-only; single/batch apply; edited plan persists across real revisioned undo/redo saves; duplicates and concurrent writes; unsafe/legacy batches; source revision changes including a real re-extraction between the last read and commit; obsolete leases, failure, retry, and reanalysis.
- `client/test/quality-fixes.test.mjs`: desktop and 375 px browser coverage with controlled API responses; availability, cancellation, comparison, confirmation, applying lock, live canvas, history, reload, dirty/stale gating and conflict handling.
- Production-build browser check with an isolated Express API and standalone MongoDB: preview made no write; confirmation applied a two-fix batch; the worker returned a current report; Undo and Redo persisted through normal saves; the downloaded editable PPTX contained the fixed geometry.
- Browser and PPTX geometry are structurally verified via the shared helpers and OOXML; external font substitution and pixel-perfect Office rendering are outside this verification.

Final regression results: Phase 7 **42/42**, Phase 6 **16/16**, backend smoke **422/422**, editor/Quality **11/11**, homepage **17/17**, and PPTX structure **144/144**. The root production build passed.

## Roadmap

[Stage F](PHASE_7_STAGE_F.md) subsequently adds advisory AI critique. [The project roadmap](../README.md) records Phase 8 — Advanced Presentation Design and Theme Engine; Phase 9 — Native PowerPoint Animations and Transitions; and Phase 10 — Final Integration and Production Verification. These phases are planned only.
