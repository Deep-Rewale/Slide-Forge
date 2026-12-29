# Phase 7, Stage I — Final integration and verification

Stage I closes local integration for Phase 7. It leaves Phase 8 and Phase 9 at the architecture-assessment stage. See [Phase 7 completion](PHASE_7_COMPLETION.md) for the architecture, API, lifecycle matrix, evidence, and remaining production checks.

## Baseline and focused fixes

The pre-change run matched the reported baseline: Phase 7 **101/101**, Phase 6 **16/16**, smoke **422/422**, editor/Quality **16/16**, history browser tests **2/2**, homepage **17/17**, PPTX structural checks **144/144**, and a successful production build.

| Finding | Stage I change |
| --- | --- |
| A revision or extraction could change while an obsolete deterministic job still appeared active. A source being reprocessed could briefly leave the old report exposed as current. | Bind status reads to the saved revision, report/job metadata and source epoch, hide obsolete work as stale, reject new analysis while extraction is busy, and recheck source/project ownership before a worker publishes. Legacy extraction-only records remain supported. |
| Single-slide suggestions checked edit timestamps but did not check the independent source publication fence. | Check source readiness at admission and the extraction identity and epoch again before returning a draft suggestion. |
| Missing or corrupt PPTX bytes left the same artifact advertised as downloadable. | A compare-and-set marks the exact failed artifact retryable without affecting a newer job. Download errors in the editor and project card expose the recovery action. |
| A project could be deleted while export was writing bytes; the orphan presentation could still receive the resulting storage pointer. | Recheck project ownership after storage write and before publication; remove the unpublished file when the claim is no longer usable. |
| Startup handled lease-less planning, export and deterministic analysis, but could leave an old AI review or proposal marked active without any lease. | Apply the same retryable recovery to lease-less critique and refinement. Real held leases still belong to durable recovery. |
| Express rejected oversized bodies but translated the error to generic `400`. | Keep the existing 1 MiB limit and return `413 PAYLOAD_TOO_LARGE`; malformed JSON still receives `400`. |

No rules, theme designs, homepage designs, providers, or renderer operations were added. The Stage E operation remains a reviewed position-only correction; Stage G still selects one exact existing line for an eligible generic headline.

## Integration coverage

- `server/test/phase7-integration.test.mjs` checks stale jobs, busy extraction, cross-account and anonymous access across 25 route operations, JSON body limits, simultaneous export starts, missing artifacts, deleted sources, restore versus edit and export, snapshot byte limits, deletion during storage write, and lease-less recovery.
- `server/test/phase7-restart-integration.test.mjs` starts fresh Express processes against an isolated standalone MongoDB. It replays persisted expired claims for deterministic reports, AI critique, AI refinement and export, checks saved revisions, checkpoints and downloads, verifies changed renderer/model inputs stale the affected results, and exercises dry-run and applied retention. It also severs the API's Mongo connection to verify a safe `503` and coherent reads after reconnection.
- The existing engine suite covers all 33 rules, including the added assertions for invalid legacy geometry and missing image metadata. The existing export regression still verifies corrupt bytes fail integrity validation and now checks that the same saved revision can rebuild successfully.
- `client/test/stage-i-live.test.mjs` uses Playwright with the built client, actual HTTP and standalone MongoDB. The small deck exercises registration, login, project creation, file selection/inspection, planning, content and layout autosave, undo/redo, deterministic findings, fix preview and apply, rerun, AI critique and both refinement decisions, named checkpoint, historical comparison and explicit restore. It exports after edits, fixes, accepted refinement, undo, redo and restore. The larger 24-slide deck checks all seven extraction formats in one plan, a source-backed chart, table and image, reviews, source reprocessing, stale-download rejection, and re-export with the same editable revision.
- The live walkthrough uses normal APIs to seed repeatable layout and headline fixtures after the mock provider generates a plan. These fixture edits use verified source locators and make review eligibility and affected elements testable without depending on subjective generated copy. After Express restarted, both saved plans, original checkpoint IDs, artifact IDs and downloaded SHA-256 values matched.

The Phase 7 test glob includes Stages E/F/G/H and Stage I. For a dedicated browser run, build `client/`, start Express with the approved local mock and a test MongoDB and storage root, start the production client preview, and run `npm run test:stage-i:live` in `client/` with `SLIDEFORGE_STAGE_I_PREVIEW_URL` set. The existing `npm run test:stage-h:live` remains the focused browser export-race workflow.

## Audit boundaries

Quality reports, critique and refinement deliberately reuse the same normalized extraction identity primitives, but each binds the rules/provider/configuration relevant to its own job. Preview and generation share theme, layout and data helpers; the preview is still a browser approximation of PPTX layout. Checkpoints and files deliberately have different retention and identity. Older summaries, valid retained checkpoints and local undo snapshots continue to use their existing schemas and flows.

All provider-dependent end-to-end checks used the deterministic mock. Existing OpenAI/Gemini adapter tests covered structured envelopes, retry/timeout/quota and sanitized failures. The two live decks also opened in desktop PowerPoint and ran as slideshows; the sampled Windows Office build is recorded in the completion report. Real-provider quality, production deployment, real S3 and wider Office compatibility remain unverified.

An editor/Quality run shared with backend and browser suites reported 15/16; the command retained only the summary, so the failing case was unavailable for diagnosis. A logged isolated run and a logged run alongside the full server regression both passed 16/16; the incident was not reproduced. No assertions were removed or relaxed. Full Phase 7 also caught an invalid fixture-only upload key and a legacy direct-analysis compatibility regression; the fixture and normal-worker scope were corrected before the final pass.
