# Phase 7, Stage G — Reviewed AI headline refinements

In a saved deck, open **Quality → AI critique** and run a review. On an eligible finding, choose **Preview AI improvement**, wait for the proposal, then select **Review AI proposal**. Compare the original and proposed slide and explicitly accept or reject. Closing the preview keeps a ready proposal available until it expires. Stage E deterministic fixes remain separate.

## Audit and architecture

Stage G reuses the [Phase 7 audit](PHASE_7_AUDIT.md), the editor and renderer plan contracts, the [Stage E](PHASE_7_STAGE_E.md) reviewed-save transaction, and [Stage F](PHASE_7_STAGE_F.md) AI provider, citation, source-revision and report identity. The deterministic rule registry still has **33** rules.

The existing single-slide regeneration endpoint returns a complete schema-validated slide suggestion to the editor. It has a broader scope and is unchanged. A critique-driven improvement uses the same `createProvider` / `completeStructured` path but asks the model to choose one exact-text option from a strict schema. It cannot return a new slide or `PresentationPlan`. The server builds the operation and validates it independently. `qualityRevisionEdit.js` shares the atomic reviewed-save logic with Stage E; proposal generation never invokes that logic.

| Critique recommendation | Stage G eligibility |
| --- | --- |
| Slide-level clarity: `unclear-title` or `weak-message` | **Conditional** on a generic heading, a supported template, and at least one visible complete existing line whose promotion preserves layout and fit. |
| Rewording body, subtitles, bullets, notes, or narration | **Manual review.** Semantic and attribution equivalence cannot be established reliably from an arbitrary rewrite. |
| Presentation narrative, audience and tone | **Advisory.** No cross-slide change, order change, or free-form audience adaptation. |
| Visual communication and structural/layout alternatives | **Advisory.** No change to a slide type, layout, placement, or theme. |
| Data communication, chart captions, sources or evidence | **Manual/advisory.** No changes to chart or table data, captions, citations, or evidence. |

## Allowed operation and validation

`replace-slide-title` is the only operation. Its target is the saved slide number and `title` element within a bound plan revision. Eligible types are **agenda**, **executive summary**, and ordinary **text**. Headings must match a short allowlist of generic English labels such as “Agenda”, “Overview”, “Key findings”, or “Results”. The server creates each proposed title as `original title — exact existing line`. It copies a complete visible subtitle, body line, or one of the first eight visible bullets. It keeps that line in its original place as well. It excludes partial, multiline, repeated, clipped, unsuitable, or overlong candidates.

The proposal is a strict server-produced record: proposal ID, presentation and slide identities, finding ID, plan version, critique timestamp, exact source revisions, engine version, category, operation kind, option ID, reason code, original/proposed/excerpt values, preservation checks, remaining deterministic findings, and creation and expiry timestamps. The model can only choose an option and a reason enum, or return `no-change`. There is no client or provider field for arbitrary patches, new text, or new citations.

Before preview and again at acceptance, the server checks:

- The saved slide, original title, operation and exact existing excerpt. Facts, numbers, units, dates, names and qualifications are never paraphrased or deleted. Other text, notes, placement overrides, citations, charts and tables are untouched.
- The original deck round-trips through the ordinary editor save path for undo. The resulting deck must pass the editor and PPTX schemas. Validation does not persist a normalized copy.
- The target's existing citations resolve in the current normalized source catalog. The provider sees at most two excerpt snippets from those locations, without citation IDs. A resolved locator is not proof of factual correctness.
- The shared browser layout keeps the same boxes, alignment and fitted sizes. The PPTX title fitter must retain the complete title without shrinking below the previous fitted size or 18 pt. All uncapped deterministic rules run against both versions; any new finding, including a critical issue or a cross-slide duplicate, blocks the edit.

Promotion can change which existing statement the reader notices first. Before accepting, the author should review that emphasis and attribution. Exact-text and rendering checks are not proofs of semantic or factual correctness.

## Provider and limits

The existing OpenAI, Gemini and deterministic mock adapters use the configured model. No provider-specific planning or persistence system was added. Missing provider credentials prevent new generation with a safe `503`; a previously validated ready proposal needs no new AI call to apply when its binding still matches.

The system prompt defines the task. The selected advice, slide data, neighbors, declared purpose/audience, layout and source snippets are serialized as untrusted data. The model has no tools, network actions, credentials in the prompt, patch access, or discretion over what the server saves. Strict output validation and repair reject unsupported fields, options, and slide numbers. Raw prompts and completions are not saved or returned.

| Limit | Value |
| --- | --- |
| Mutation scope | One slide, one title, and one exact excerpt; at most five candidate headlines |
| Title and source excerpt size | Up to 96 characters per proposed title; up to two 160-character source snippets |
| Input and output | 12,000 UTF-8 prompt bytes including system text and repair; 512 requested output tokens and 2,048 completion bytes |
| Calls | One selection with at most one structured repair and one transient HTTP retry per submission: four vendor HTTP calls per worker attempt, eight if the first interrupted lease is replayed |
| Duration and outstanding work | 45-second AI deadline per attempt; one persisted latest slot per deck, with a 30-minute lifetime from enqueue |
| Request rate | Six generation POSTs per account per 15-minute window per API process; normal API limiter also applies |

## API and lifecycle

All paths below are relative to `/api/presentations/:presentationId/quality/refinements`. They are authenticated, owner-scoped and `private, no-store`. The request bodies are strict.

| Request | Body and result |
| --- | --- |
| `POST /` | `{ planVersion, critiqueAnalyzedAt, findingId }`. Returns `202` for queued/active or `200` if the same proposal is ready. Includes `deduplicated`. |
| `GET /` | Latest state and proposal when ready, plus server-derived `eligibleFindingIds`, provider availability, presentation revision, and critique timestamp. |
| `GET /:proposalId` | State and proposal if ready. A replaced, unknown or foreign ID is `404`. |
| `GET /:proposalId/status` | Same status metadata without the proposal payload. |
| `POST /:proposalId/apply` | `{ planVersion, confirmed: true }`. Returns authoritative `presentation`, queued `quality` state, and applied refinement identity. |
| `POST /:proposalId/reject` | `{ planVersion }`. Marks a ready proposal rejected; the plan is unchanged. |

Statuses: no request, queued, processing, ready, failed, stale, expired, applied, and rejected. `400` means invalid shape, `401` missing session, `404` absent or foreign presentation/proposal, `409` stale revision or conflicting proposal state, `410` expired apply/reject, `422` ineligible recommendation, `429` request rate, and `503` provider availability. Generation failures settle to a user-safe failed state with explicit retry. Replacing an old terminal slot removes its old proposal; there is no durable proposal history.

## Durability, freshness, and editor behavior

`refinementService.js` registers an indexed `Presentation` work slot on the existing durable queue. There is no new collection or job runner. One drain per process uses the shared ten-minute lease, two durable attempts, interruption recovery, and fenced backoff. Claim tokens and the unique proposal ID fence completion, failure and retry. The binding includes the saved plan and critique identities, brief, theme, configured model/engine, source revision tuples and the source publication epoch. The worker checks ownership, expiry, and binding before the AI call and before publishing; apply checks them again and refuses conflicts.

Accepting uses one MongoDB compare-and-set to persist the title, increment `planVersion`, consume the proposal, keep the previous export stale, and queue deterministic analysis with a new lease. The previous critique and incompatible work become stale by identity; AI critique does not rerun automatically. Source extraction changes are fenced for normal application writes. Direct writes bypassing the application's revision fields are outside that guarantee.

The inspector shows the critique finding, changed title text, both slides using the existing canvas renderer, server validation, remaining findings, and an uncertainty note. Unsaved drafts and busy/stale work cannot be applied. A successful edit uses the same history handoff as Stage E: one undo entry and no second PATCH on accept. Undo and redo use ordinary versioned autosave; each invalidates the prior report. Reload preserves the saved result and resets session-local history.

## Verification and limitations

- Baseline: Phase 7 **69/69**, Phase 6 **16/16**, smoke **422/422**, editor/Quality **14/14**, homepage **17/17**.
- Stage G adds `server/test/phase7-refinement-engine.test.mjs`, `server/test/phase7-refinement-api.test.mjs`, and `client/test/quality-refinement.test.mjs`. They cover output rejection and repair, source locators, exact text and numeric preservation, stale and concurrent requests, leases and expiry, explicit decisions, editor conflicts, and native PPTX content. Phase 7 includes the separate Stage E and F regression files.
- The recurring gallery timeout reproduced before Stage G in isolated reruns. A pointer trace showed the card briefly receive and then lose pointer events as the active ribbon reverted to a mid-scroll state after “Browse all decks”. The in-page link now uses the same bypass as the direct gallery link. The landing layout and hover effects are unchanged. The test still asserts pointer entry, magnet movement, and pointer leave, and now also requires the actual anchor position. The focused test passed five consecutive runs and the full homepage suite passed **17/17**.
- Live Chromium on the production build, real Express and standalone MongoDB verified upload, plan generation, critique, proposal, the two slide previews, acceptance, deterministic rerun, stale critique, persisted undo/redo, reload and a six-slide editable PowerPoint. The live export contained the saved headline, source footer, notes and a native table; separate PPTX tests verified native charts and untouched values.
- No authorized OpenAI or Gemini credentials were configured. Mock verification proves the workflow and invariants; it does not measure real model judgment. Fit checks are estimates, and PPTX format verification is structural rather than a visual inspection in Office. Unsupported layouts, older plans that won't round-trip unchanged, unresolved citations, and unsupported categories must be handled in the ordinary editor.

Final suite results: Phase 7 **92/92**, including Stage E and Stage F; Phase 6 **16/16**; smoke **422/422**; editor/Quality **16/16**; homepage **17/17**; and PPTX structure **144/144**. The production build passed. Stage H awaits review.
