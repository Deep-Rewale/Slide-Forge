# Phase 7, Stage H — Version history and revision-safe PowerPoint export

In the editor, open **Version history** to save a named checkpoint, browse older checkpoints, or open a read-only preview. The comparison is against the latest **saved** deck. Choose **Restore checkpoint**, then **Confirm restore** to make the selected content current. **Export details** shows the status of the saved revision, its PowerPoint, and deterministic and AI reviews.

## Revision, checkpoint, and artifact identities

- **Editable revision:** `Presentation.planVersion` is the sole optimistic concurrency counter for editing. A legacy record without it starts at zero. Plan/theme saves, regeneration, accepted reviewed edits, and restores advance it. Viewing history, naming a checkpoint, running reviews, and rendering a file do not. A source extraction epoch fences source publications; it does not count edits.
- **Checkpoint:** A UUID and schema version identify an immutable, server-created copy of the saved plan, theme, enriched citation locators, selected source IDs, and exact normalized extraction revisions. The entry records the original `planVersion`, reason, name, timestamp, and source checkpoint ID when applicable. A SHA-256 fingerprint covers canonical plan, theme, source order, and extraction revisions. Metadata pages exclude plan bodies, extraction tuples, and the fingerprint.
- **PowerPoint:** An export request has a job UUID. A successful immutable storage write has a separate artifact UUID, bound job and presentation IDs, saved revision, plan fingerprint, optional matching checkpoint ID, theme, extraction revisions, renderer version, timestamp, and SHA-256 content checksum. A checkpoint reference is provenance; it does not pin checkpoint retention. Internal storage keys, source states, and lease details are not returned.

## Checkpoint policy and limits

The first successful planning result creates an initial checkpoint. Full regeneration and accepted Stage E and G operations preserve the preceding saved state when compatible. Regular autosaves and session-local undo/redo create no checkpoints. Users can explicitly name the saved state, including one already captured automatically. Repeating a named request for the same content and name is idempotent. Automatic operations reuse equivalent retained content; restore preserves the immediately preceding revision unless it already has an equivalent checkpoint at that revision. Oversize or incompatible plans skip an automatic checkpoint; an explicit checkpoint or a restore that cannot preserve its previous plan fails visibly.

Each presentation retains at most **eight checkpoints**, each limited to **512 KiB of serialized JSON**, with a **90-day** visibility limit and **four entries per page**. New entries evict the oldest by insertion order. `npm run storage:cleanup` reports expired history; `npm run storage:cleanup -- --apply` physically prunes it. Count and byte bounds apply even without running maintenance. Checkpoints are private fields on their presentation, so no history collection, cross-document transaction, or backfill is needed. Pre-existing decks can create a named checkpoint on demand. The write limiter permits up to 30 checkpoint/restore requests per authenticated account per configured window, per process; the standard API limiter still applies.

## Preview, comparison, and sources

The preview uses the existing canvas with editing and positioning controls disabled. It shows saved slide content, theme, notes, and citations. Inline edited chart/table data are part of the snapshot. Derived visuals use the original extraction only while every saved dependency still matches. If a file is deleted, reprocessed, busy, or otherwise unavailable, the historical text and captured inline visuals still render; current assets are never substituted. An individually unreadable asset is shown as unavailable. Source deletion removes upload bytes and normalized content, while checkpoint text and locators remain subject to presentation retention.

Slides have revision-local ordinals, no permanent IDs. Comparison pairs unique matches by exact content, then matching non-title content, then a unique normalized title. It reports deck title, theme, other saved settings, source changes, and slide title, text, layout, visuals, notes, citation and relative-order changes. Insertions/removals are reported where the pairing permits; otherwise it lists unmatched slides on each side and flags uncertainty. A newly inserted slide does not mark every following slide as reordered.

## Restore and durability

Restore requires the owner, expected `planVersion`, explicit confirmation, a supported and intact snapshot, and a non-busy presentation. It verifies the original source selection and extraction identities, re-resolves citation locators and visual/grid dependencies, and checks that both plans can be accepted by the ordinary editor save path. A missing source, changed extraction, unresolved locator, unsupported snapshot, invalid visual dependency, superseding save, or concurrent restore cannot silently replace the deck. An unchanged checkpoint is a no-op conflict.

One compare-and-set on the presentation preserves the prior state, installs the historical plan and theme, advances `planVersion`, invalidates earlier Stage E confirmation tokens, retires earlier AI work, makes the previous PowerPoint stale, and replaces the deterministic analysis job. A successful editor restore has one Undo entry and no follow-up PATCH; Undo and Redo use ordinary revisioned autosave. A failed replan can recover via its existing history even if no current plan remains; there is no previous editor plan to undo in that case. The restore clears original planning analysis/provenance for the replaced plan. The separately stored planning request brief remains the current regeneration brief.

This is a **single-document atomic write on standalone MongoDB**: the old-deck checkpoint, restored revision, and queued deterministic analysis commit together or none does. On interruption the durable queue can resume a committed job; a lost HTTP response can be resolved by rereading the saved revision and history. Durability depends on MongoDB’s journaling and write concern. There is no transaction spanning uploads, extracted content, projects, and object storage. Normal source writes fence the presentation before replacing or deleting extraction content; restore and export also reread source dependencies. A source or project mutation overlapping a final check can still invalidate an otherwise committed result. Direct database writes or out-of-band storage changes do not participate in the application fences. If the parent project is deleted first, owner reads stop immediately and maintenance removes orphaned presentation data. Deleting the presentation itself removes its checkpoint array with it.

## PowerPoint publication and download

The renderer reads a claimed saved plan and theme, and loads only the recorded usable extraction revisions, in source selection order. It rechecks the job, revision, source state/epoch, renderer configuration, and owner/project around rendering and publication. The final CAS requires the live claim token and job, expected revision and source epoch. A competing editor save can supersede an active export; a cancelled claim cannot publish or overwrite the new revision. Worker retries use the existing bounded leases and a fresh artifact UUID per attempt.

The validated package is written under an immutable key before publication. A rejected claim removes its staged artifact when possible. An ambiguous DB write leaves the bytes for reconciliation so a potentially committed file is not deleted. A prior artifact remains stored and stale after ordinary editing or restoration, including while a replacement is rendering, and is removed after successful replacement. Explicit deletion and full replanning keep their existing file cleanup. Maintenance removes unreferenced objects after the existing 24-hour grace period.

Default download is owner-only and current-only. The editor supplies the expected revision and job ID; the API still supports an unqualified current download. Both verify freshness and integrity and recheck the saved pointer after reading bytes, before starting the response. A change after response transmission starts cannot recall those bytes. Older artifacts without binding metadata require regeneration before they can be downloaded as current. Stage H does not offer historical export.

Deterministic findings, critique, and refinement are advisory. **Export details** reports the saved revision, current or stale PowerPoint, unresolved deterministic finding count when available, AI statuses, and any current renderer warnings. The editable PPTX renderer exports native shapes/text, charts and their workbooks, tables, notes, and citations as supported. A busy source can temporarily block an export while its inputs change; missing inputs can use the renderer's existing fallbacks.

## API

Paths below are relative to `/api/presentations/:presentationId`. History and export review responses are `private, no-store`; foreign or unknown records return `404`.

| Request | Input and result |
| --- | --- |
| `GET /versions` | Optional `?before=<checkpoint-uuid>`. Returns metadata, a next cursor, and the saved revision. An evicted cursor requires a refresh. |
| `POST /versions` | `{ planVersion, name }`. Returns `201` for a new checkpoint or `200` when the same name and saved content already exist. |
| `GET /versions/:versionId` | Read-only plan, checkpoint metadata, source availability, comparison, and restore preconditions. |
| `GET /versions/:versionId/slides/:slideNumber/asset` | Inline saved asset, original derived visual when available, or an unavailable response. |
| `POST /versions/:versionId/restore` | `{ planVersion, confirmed: true }`. Returns the authoritative presentation, restored checkpoint ID, and deterministic queue state. |
| `GET /export-review` | Saved/export revision, artifact ID, freshness and advisory statuses. |
| `POST /generate`, `GET /status`, `GET /download` | Existing export paths. Status includes bound job/artifact metadata; download accepts `?planVersion=<n>&jobId=<uuid>`. |

## Verification

Stage H adds `server/test/phase7-version-history.test.mjs`, `server/test/phase7-export-revision.test.mjs`, `client/test/version-history.test.mjs`, and `client/test/stage-h-live.test.mjs`. The export tests force a competing save after a file write but before publication and while a download is reading bytes. The history tests cover retention, strict shape, ownership, failed-plan recovery, concurrent restore, stale reviews and prior Stage E approvals, and deterministic comparison.

The live test uses the production client build, Express, standalone MongoDB, and the configured mock model. It verifies real CSV ingestion, initial/named checkpoints, saved edits, explicit refinement, competing save during export, historical visual preview and comparison, restore, automatic deterministic reanalysis, and a new six-slide download with native text, chart, embedded workbook, table, notes, and citations. Run it with `SLIDEFORGE_STAGE_H_PREVIEW_URL` set to the local preview URL and `npm run test:stage-h:live` in `client/`.

| Check | Result |
| --- | --- |
| Phase 7, including E/F/G and nine Stage H server tests | 101 passed |
| Phase 6 | 16 passed |
| Smoke | 422 passed |
| Editor/Quality browser suite | 16 passed |
| Stage H browser suite | 2 passed |
| Homepage browser suite | 17 passed |
| PPTX structural verification | 144 passed |
| Client production build and live workflow | Passed |

The mock verifies the workflow and invariants, not OpenAI or Gemini output quality. PPTX verification inspects OOXML rather than opening the result in desktop PowerPoint. Stage I is paused for review. The roadmap remains Phase 8 — Advanced Presentation Design and Theme Engine; Phase 9 — Native PowerPoint Animations and Transitions; Phase 10 — Final Integration and Production Verification.
