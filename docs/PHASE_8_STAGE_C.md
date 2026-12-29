# Phase 8 Stage C — Versioned design architecture

Stage C is an experimental path in the existing workspace, PowerPoint worker and deterministic Quality engine. The approved [Stage B research](PHASE_8_DESIGN_RESEARCH.md), [specifications](PHASE_8_THEME_SPECIFICATIONS.md) and [44 studies](../artifacts/phase-8-stage-b/README.md) remain the design source of truth. The two implementations prove the architecture; neither is a complete theme. [Editable files, matched renders and reproducible review](../artifacts/phase-8-stage-c/README.md).

## Audit and baseline

The implementation follows the [Stage A audit](PHASE_8_AUDIT.md) and uses the three Stage A atlas decks and the corporate table collision as package characterization fixtures. The source inspection covered `PresentationPlan`, the separate AI and editor validators, Mixed plan storage, normalized legacy geometry/text placements, editor history and autosave, `pptxRenderer` and the Phase 7 Quality rules. [Phase 7 completion](PHASE_7_COMPLETION.md) and [Stage H](PHASE_7_STAGE_H.md) supply the revision, retention, restore and export publication contracts.

| Regression | Baseline | Stage C |
| --- | ---: | ---: |
| Phase 7 server | 111/111 | 111/111 |
| Phase 6 server | 16/16 | 16/16 |
| Backend smoke | 422/422 | 422/422 |
| Editor and Quality browser | 16/16 | 16/16 |
| Version history browser | 2/2 | 2/2 |
| Homepage browser | 17/17 | 17/17 |
| PPTX verification | 144/144 | 144/144 |
| Vite production build | Pass | Pass |
| Stage H live production-build workflow | 1/1 in Phase 7 | 1/1 |
| Stage I live production-build workflow | 1/1 in Phase 7 | 1/1 |

The history suite’s script is `test:stage-h`; the initial attempt to call `test:history` was a script-name error. A temporary live harness launched from stdin with `--input-type=module` failed during file extraction; launching the same harness from an `.mjs` file removed the inherited worker flag, and both unchanged live suites passed.

## Immutable registry and compact pins

- `design/designRegistry.js` validates closed theme and layout records and exposes lookup-only registries. Package keys are `id@version`; duplicate keys, bad boxes/permissions, inadequate solid-surface text/mark contrast, incompatible grids/capabilities and unavailable fallback chains fail registration. Definitions are deeply frozen and the two published fixture definitions and image digest have golden checks.
- `design/experimentalDesigns.js` registers the Stage B **Data Intelligence** and **Cinematic** tokens, grids, type scales, margins and density targets. Preferred variants: `plot-ledger@1` → `unit-ledgers@1`, `full-bleed-hero@1` → `quiet-intertitle@1`. Layouts declare semantic types, required and optional slots, protected override boxes, asset requirements, capacity, editable PowerPoint capabilities, and exact overlap/bleed pairs. The resolution policy implements these four compositions; new families must add explicit eligibility and resolution logic.
- `design/designPins.js` validates optional `slide.design`: UUID, `policy: "stage-c.1"`, exact `{id, version}` theme and layout pins, optional immutable asset revision and focal fractions, or typed period and per-series units. It also validates semantic compatibility and deck-local UUID uniqueness. Unknown pins fail closed. The AI plan schema and its fifteen types are unchanged.
- Publish changes as additional records and update only the defaults for newly opted-in work. Keep the old layouts, fallback dependencies, font decisions, resolver policy and asset revisions available for live plans **and retained checkpoints**. Do not replace a published definition, re-point an existing fallback to `latest`, or include the registry’s aggregate version/hash in a deck identity.

## Resolved-slide contract

`design/resolveSlide.js` is synchronous and pure given a validated saved slide, parent plan and asset availability. It returns `null` for legacy. Versioned output is derived, never written back to the plan. Coordinates are **inches** from the top left of a **10 × 5.625 in** canvas. Type uses **points** and explicit line spacing; manual overrides and focal inputs use normalized fractions. Chart inner plot bounds are normalized fractions of the chart object. Browser geometry and the PPTX backend convert from this shared representation.

The result carries slide ID/type, requested and selected pins, policy, native capability requirements, background, source locators, logical groups, diagnostics and fallback reason. Elements carry semantic content references, role, box, appearance, z-order, logical reading order, editable payload, fit status/lines, crop and named overlap/bleed permissions. A picture’s frame can reach all edges; the crop describes the scaled original and the window into it. Chart and table payloads specify the display labels and exact values, shared axis range/ticks or no scale, per-column alignment, cell breaks and row height.

The resolver takes a compatible registered layout, not arbitrary AI or user geometry. Fixed budgets govern fitting and slot use; there is no data or asset inference. Text that cannot fit at its role floor is kept in the saved plan and in export notes, with a visible notice on the slide and diagnostics in the workspace. Over-budget ledgers carry the complete rows to notes rather than showing an unexplained subset. Missing optional copy occupies no element. Source locations remain attached; if a footer cannot safely fit, the full footer is preserved in notes and raised by Quality. The original notes remain available.

### Font policy

The Stage B preferred families remain recorded: Space Grotesk/Manrope and IBM Plex Sans/Mono. The fixtures pin **Arial** and **Consolas** on both backends for the Latin roles. They select static regular/bold weights and choose a whole-box fallback for Japanese, Korean, Han, Arabic/Hebrew or Devanagari. Arial, Consolas, Yu Gothic, Malgun Gothic, Microsoft YaHei and Nirmala UI were present on the Windows review machine. Script choice and conservative line fitting were tested programmatically; visual verification was on the Latin review fixtures. The choices are not proof of identical font availability, shaping or metrics on another machine. No fonts were bundled or embedded; Stage B’s licensing references still apply.

### Overrides and stable identity

- Compatible existing placements use the same saved percentage shape. Versioned edits are constrained to their resolved field’s region for keyboard nudge, drag, resize and sliders. An incompatible saved box is retained and diagnosed; the renderer uses the safe slot. New incompatible geometry fails save; a pin switch cannot simultaneously replace the stored positions of the same pinned slide. The editor does not offer a design-switch action.
- A pinned slide UUID moves with the slide. Slots such as `title` and `table` identify semantic and resolved content as `slideId/slot`. A logical group uses `slideId/scene` or `slideId/evidence`. Editing content and changing order do not re-key the slots. A variant can hide an object: an alternate ledger never impersonates the unavailable chart target.
- Duplicating a pinned slide allocates a UUID and removes its continuity declaration. Undo/redo and checkpoints retain the original IDs. The optional continuity key applies to the pinned hero instance on each slide; no animation operation consumes it yet. Grouped bullets are one slot; per-bullet and dynamic entity IDs are future work.
- PptxGenJS `objectName` writes a stable `sf:<slideId>/<slot>` name. Resolve each emitted name to the unique slide-local numeric `p:cNvPr/@id` from that export; numeric IDs are **not** persistent keys. Legacy slides stay revision-local, with no ordinal-derived permanent IDs, mutation or backfill. Historical comparison matches pinned slides by ID before legacy-only heuristics.

## Native export and the legacy object-ID correction

PptxGenJS **4.0.1** assigns native tables `intTableNum * slide._slideNum + 1`; shapes, text, images and charts generally use the drawing object’s `idx + 2`. On the Stage A corporate table slide, `Table 0` and footer `Text 3` both received **6**. `objectName` sets the name only and cannot repair the numeric collision. The dedicated failing fixture builds a text-and-table slide straight through the installed library.

`pptx/pptxObjectIds.js` scans generated `ppt/slides/slideN.xml` parts only. It reserves the non-table IDs and moves a colliding native table’s `p:graphicFrame/p:nvGraphicFramePr/p:cNvPr/@id` to the next unused integer above the original range. It changes no relationship IDs, chart parts, embedded workbooks, table XML, notes, or drawing order. If a connector or animation target references an ambiguous ID, it refuses to guess; package verification also rejects duplicate IDs and unresolved native targets in the generated slide parts. Existing downloadable artifacts are not rewritten or revalidated in place. New exports use the correction on both paths. The corporate table changes from **6 → 7**, retaining footer **6**, with byte-identical PNGs from the same desktop PowerPoint build.

The opt-in adapter emits native text, shapes, tables, pictures and a PowerPoint column chart with an embedded Excel workbook. The browser uses the same outer boxes, inner chart plot, type fit, palette, source text and focal crop. Native Office glyph spacing, raster interpolation and chart margins can still differ. Desktop review caught a table compatibility error outside the XML well-formedness checks: PptxGenJS needs `valign: "middle"` for table cells; `"mid"` had emitted an unsupported anchor. Both the corrected native attribute and Office open are covered by verification. The one-series palette is passed as a one-color array because PptxGenJS interprets multiple colors on a one-series bar chart as per-point overrides.

## Fixture results and Quality

| Slide | Result |
| --- | --- |
| Cinematic reveal | Source-independent original repair lamp illustration, native editable headline and solid protected title/credit surfaces. Shared focal crop and full-bleed picture, with intentional overlay pairs. The PNG and original SVG are maintained outside the plan. |
| Data Intelligence evidence | Stage B pilot shows **38, 45, 54, 62%** in a native chart and aligned native ledger; the ledger labels raw visits separately. Weeks, units and the cited fixture log are visible. |
| Cinematic without a picture | `quiet-intertitle@1` uses a dark field, title and amber rule. The missing-asset reason is visible in the workspace, Quality and export warnings/notes. |
| Data Intelligence mixed units | Percentages and visit counts resolve to labeled editable tables with no shared axis. The reconciliation preserves the supplied four-week scope and 130 visits. The worksheet values are never rescaled. |
| Legacy close | Same deck still runs the legacy conclusion handler. |

Quality keeps all **33** existing rules and the legacy path. Only opted-in slides measure resolved boxes/fit, roles and the specific pairwise permissions. A full-canvas background and named protected overlays pass; unintended overlap, out-of-bounds text and hidden citations still produce findings. Design diagnostics map to existing finding types with a diagnostic code and message, and repetition uses the resolved layout. The resolver’s geometry estimates are not pixel-based clipping detection. Legacy deterministic auto-fix keeps its original eligibility; versioned diagnostics do not automatically rewrite content or placement.

## Checkpoints, freshness and deployment

- Each opt-in slide carries its own `design`; a deck may mix legacy and pinned slides. The Mixed model needs no migration; editor/render/checkpoint readers validate the optional envelope, while `PresentationPlan` for the AI remains legacy. Save, autosave, duplicate/reorder, historical preview, revision comparison, restore, undo/redo, restart-read, named checkpoints and automatic predecessor checkpoints were exercised with saved design pins.
- Stage H retains its `planVersion` compare-and-swap, source revision/epoch fences, restore preflight, worker leases, checkpoint rules, artifact checksums and rechecked download. The checkpoint hash already includes the exact plan. Versioned exports also carry a hash of **only** the pinned design inputs for that plan, including position in the deck, policy, asset revision and evidence descriptors. Legacy artifacts still have their original identity with no additional field. Designs are not globally hashed. No existing Quality, critique or refinement result is invalidated merely by deploying the registry; a saved revision change fences their previous results as before.
- Default: `SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES` is unset. First deploy dual-read code, browser bundle, worker and matching required asset bytes everywhere; drain old workers before enabling writes. Then enable `SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES=1` only on the isolated opted-in environment. A developer may submit a validated plan with exact pins through the existing revision-fenced editor PATCH. No application gallery or automatic upgrade writes the contract. Existing pinned records remain readable, editable without changing pins, restorable and exportable when writes are switched off.
- To roll back, stop admitting new or changed pins and drain new-format jobs. You can roll back **write admission** on dual-read code immediately. An older release that cannot read `design` cannot safely own pinned records or their retained checkpoints. Return to it only after isolating those records or executing a separately approved, loss-aware downgrade/restore; keep readers and historical dependencies on the dual-read release in the meantime. Unsupported historical pins return an incompatibility error without a restore, and a current incompatible pin blocks rendering instead of silently selecting another theme. An omitted picture pin takes the intertitle; a deployed worker missing the bytes for a known revision refuses export so it cannot publish a different composition from the browser.

## Resource measurements

Windows, Node 22.18.0. Medians of 10 warm resolver runs after two warm-ups. Worker column includes startup, native generation and ZIP/XML verification. Peak is process-wide RSS with one worker in a fresh child process, not incremental thread RSS or a concurrent load test. The image-heavy profile repeats the permitted illustration to stress native embedding.

| Profile | Slides | Median resolve | Worker + validation | Request bytes | Checkpoint bytes | PPTX bytes | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Small mixed | 5 | 2.1 ms | 467 ms | 4,053 | 4,496 | 576,701 | 144.3 MiB |
| Data-heavy | 24 | 16.2 ms | 677 ms | 29,569 | 30,012 | 1,338,713 | 191.0 MiB |
| Image-heavy | 24 | 4.6 ms | 890 ms | 14,797 | 15,240 | 9,980,196 | 185.7 MiB |
| Mixed | 60 | 19.8 ms | 825 ms | 46,873 | 47,316 | 6,483,913 | 202.4 MiB |

The existing **512 KiB checkpoint**, **1 MiB request**, and **40 MiB PPTX** limits are unchanged; no scene or image bytes are persisted in a plan. The [resource manifest](../artifacts/phase-8-stage-c/demos-metrics.json) includes maximum warm resolution. Repeated image placements add to PPTX size in this build; genuine multiple-image workloads, concurrency and other Office platforms remain later verification.

## Verification and Stage D gate

Run `npm run test:stage-c` in `server/` (**8/8**) and `client/` (**1/1**). The server suite characterizes the three legacy atlases, schema/registry validation, determinism, font selection, safe override/fallback behavior, Quality findings, native IDs/relationships/editability, and saved version and export fences. The browser suite uses a real local API/MongoDB and the application workspace, including a saved pin through nudge, autosave, duplication, reordering, checkpoint preview/restore, undo/redo, and reload. The two decks were generated and downloaded through the normal worker and checked on desktop PowerPoint; see the artifact index for exact Office verification.

The four variants are proof fixtures. Typed evidence currently uses saved chart/table data, not arbitrary extracted tables or a provider-selected layout. The image is the one revisioned fixture asset. Typography is estimated, no custom fonts embedded, and output beyond this fixture set is not Office-certified. Preview is a full-size workspace render; the legacy quick thumbnails remain summaries. Mixed scripts, very dense evidence, inaccessible assets, other Office versions/platforms, production rollout and sustained multi-worker use remain review cases. Phase 9 still owns native timing, build order and cross-slide effects.

Stage D is ready for **review of the architecture and the two native examples**. After approval, add approved packages in waves, retain v1 behavior and test comparable cover/divider/evidence/close sequences in color and grayscale, with the same font, geometry, identity and rollback gates.

## Files

| Area | Stage C files |
| --- | --- |
| Design packages and policy | `server/src/services/presentation/design/{designRegistry,experimentalDesigns,designPins,designWrites,resolveSlide}.js`, `design/assets/repair-lamp-v1.{svg,png}` |
| Native export | `server/src/services/presentation/pptx/{pptxObjectIds,resolvedSlidePptx,pptxRenderer,pptxValidation}.js` |
| Saved contracts and lifecycle | `server/src/validators/{planEditingSchemas,versionSchemas}.js`, `server/src/services/presentation/{planEditing,exportIdentity,versionService,versionComparison}.js`, `server/src/services/presentationService.js` |
| Deterministic analysis | `server/src/services/presentation/quality/{qualityEngine,qualityLayout,qualityData}.js` |
| Editor | `client/src/components/presentation/{ResolvedElements,SlideCanvas,SlideSidebar,PropertiesPanel,VersionHistoryDialog,RefinementDialog}.jsx`, `client/src/components/presentation/resolvePreview.js`, `client/src/pages/PresentationWorkspacePage.jsx`, `client/src/hooks/useSlideAsset.js`, `client/vite.config.js` |
| Tests | Both package scripts, `server/test/{phase8-stage-c.test,phase8-stage-c-persistence.test,stage-c-fixture,stage-h-fixture}.mjs`, `client/test/stage-c-design.test.mjs` |
| Documentation and review | `README.md`, `docs/PHASE_8_ROADMAP.md`, `docs/PHASE_8_STAGE_C.md`, `artifacts/phase-8-stage-c/` |
