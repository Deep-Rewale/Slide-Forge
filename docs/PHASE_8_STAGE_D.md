# Phase 8 Stage D — Eleven premium themes

The eleven approved systems are implemented as **opt-in** packages under `stage-d.1`. Each has a native 15-type PowerPoint atlas. Stage E has not begun. The visual quality decision belongs to the reviewer.

[Editable decks and matched renders](../artifacts/phase-8-stage-d/README.md) · [Color comparison](../artifacts/phase-8-stage-d/sheets/system-color.png) · [Grayscale comparison](../artifacts/phase-8-stage-d/sheets/system-grayscale.png)

## Approved evidence and implementation waves

Stage D uses the [Stage A audit](PHASE_8_AUDIT.md), [Stage B design research and reference manifest](PHASE_8_DESIGN_RESEARCH.md#reference-manifest), [approved specifications](PHASE_8_THEME_SPECIFICATIONS.md), and the three Stage B comparison sheets containing all 44 studies. It also uses the Stage B grayscale sheet and the [Stage C editable fixtures and native review](../artifacts/phase-8-stage-c/README.md). Where original supplied images were unavailable as local files, the preserved [ten-image analysis](PHASE_8_DESIGN_RESEARCH.md#supplied-visuals-ten-benchmarks) governed the design decisions. The reference decks were not redistributed.

| Wave | Pin | Visual composition |
| --- | --- | --- |
| 1 | `boardroom@1` | Paper docket with a narrow mandate column; dark numbered decision dividers; asymmetric recommendation/evidence; approval register close. |
| 1 | `swiss-grid@1` | Corner grid and red signal; asymmetric oversized ordinal; aligned comparison; modular timeline and staggered ordered steps; edge-strip proposition. |
| 1 | `data-intelligence@2` | Observed claim and KPI rail; measure band divider; dedicated aligned plot-and-ledger evidence; two-part outlook and follow-up register. |
| 1 | `cinematic@2` | Centered reveal with protected photo frame, quiet intertitle, large isolated metric, small proof plot, and final return to the opening subject. |
| 2 | `venture@1` | Asymmetric thesis with a single supported proof point; pivot field; traction line when ordered time is explicit; ask/action scene. |
| 2 | `dispatch@1` | Serif masthead and low wide photograph; reverse editorial lead; sidebar and pull quote; plot beside an editorial number; last-word close. |
| 2 | `research-folio@1` | Figure folio and study question; method/finding index; chart and reading rail; parallel observations; findings and next-study close. |
| 2 | `obsidian-systems@1` | Graphite system field and technical claim; bounded divider; spec rail; native telemetry; next-gate recap. Decorative marks encode no unverified system edges. |
| 3 | `studio-pop@1` | Bold specimen poster, violet picture mat and one coral stamp; acid-to-violet division; contrast-safe proof; reversed portfolio close. |
| 3 | `atelier@1` | Porcelain portrait mat, generous open space, serif invitation, quiet catalogue ledger and hairline evidence framing. |
| 3 | `campaign-signal@1` | Creative positioned over a peach field; plum chapter marker; indexed execution lanes; outcome plot with proof panel; action-band close. |

The four Wave 1 packages were checked in the workspace, PPTX and desktop Office before Wave 2. Wave 2’s native column/line and serif spread outputs were verified before Wave 3. The final review uses one common set of content and labels; optional cover, picture and metric roles are populated only where the design provides the relevant slot. No unprovided ask, market size, cohort, uncertainty interval, result or relationship is presented as fact.

## Coverage matrix

**D** = authored theme-specific frame. **S** = compatible shared family using the theme’s own grid, palette and typography. Both use the current premium package, and both have a native output in the theme atlas. The matrix describes preferred layouts, not a claim that arbitrary content always fits.

| Theme | Title | Agenda | Section | Exec. summary | Text | Comparison | Metric | Chart | Table | Timeline | Process | Quote | Image | Conclusion | Appendix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Boardroom | D | S | D | D | D | S | S | D | S | S | S | S | D | D | S |
| Swiss Grid | D | S | D | S | D | D | S | D | S | D | D | S | D | D | S |
| Data Intelligence | D | S | D | S | D | S | D | D | S | S | S | S | D | D | S |
| Cinematic | D | S | D | S | D | S | D | D | S | S | S | S | D | D | S |
| Venture | D | S | D | S | D | S | S | D | S | S | S | S | D | D | S |
| Dispatch | D | S | D | S | D | S | S | D | S | S | S | D | D | D | S |
| Research Folio | D | S | D | S | D | S | S | D | S | S | S | S | D | D | S |
| Obsidian Systems | D | S | D | S | D | S | S | D | S | S | S | S | D | D | S |
| Studio Pop | D | S | D | S | D | S | S | D | S | S | S | S | D | D | S |
| Atelier | D | S | D | S | D | S | D | D | D | S | S | S | D | D | S |
| Campaign Signal | D | S | D | S | D | S | S | D | S | D | S | S | D | D | S |

## Theme, layout and rendering contracts

- `design/premium/layouts.js` compiles the authored geometry into validated immutable slots. Each theme has `${themeId}-${semanticType}@1` preferred layouts and two terminal reading layouts: `${themeId}-reading@1` and `${themeId}-evidence-reading@1`. This yields **165 preferred and 22 fallback pins**. Grid columns, margins, capacity, supported text overrides, minimum native capabilities, and exact intentional overlay pairs are registered. Shared agenda, comparison, timeline/process, quote, table and appendix families are adapted with theme tokens rather than sent to a legacy renderer.
- `resolvePremiumSlide.js` uses one resolver for each theme. It measures text and visual budgets, applies compatible placements, selects deterministic fallback, and returns the same resolved geometry for all consumers. Graphics are native thin rules, rectangles, ellipses, approved pictures, and typed evidence. Where content will not fit, the chosen fallback or visible notice identifies the limit; full unavailable copy or data is preserved in notes and in its original saved fields. No Stage E continuation algorithm is active.
- `designPins.js` accepts only exact registry versions. A metric is a typed value/unit/label with optional period and actual/target qualifier; it is never inferred from prose. `evidence` describes chart units by saved series name and can explicitly identify a time order; it does not alter the data. Stable `sf:<slide UUID>/<slot>` names map to unique native IDs; eligible slide IDs and existing object names follow the Stage C lifecycle.
- The native chart contract here is categorical column and line with embedded workbooks. Unsupported chart types, unknown or unlike units, or over-capacity axes use a literal native ledger when it fits. Numbers and blank points are never substituted; a missing ledger value is shown as `—`. Native tables maintain row values, numeric alignment and the theme’s point floor. Evidence notes link the source grid and original locators. Chart axes, combined charts, genuine uncertainty expressions and advanced diagrams remain Stage F work.
- The original fixed-revision lamp and its grayscale derivative are the only approved local assets in this path. The asset source has a native picture transformation and shared focal crop; user-uploaded selection is Stage G. A valid record missing its deployed image bytes fails the export rather than publishing a different composition. Omitted pins on image-dependent layouts produce a deliberate same-theme reading variant. Opaque protective bands and mats use narrow authored overlap permissions and contrast-tested solid fields.

### Typography

The package registry retains the preferred OFL font families from the [Stage B license table](PHASE_8_THEME_SPECIFICATIONS.md#common-typesetting-and-geometry); it ships no font files or embedded fonts. Arial (regular/bold) is the pinned Office choice for the sans systems, Georgia for the three serif display systems, and Consolas for monospaced index, ledger and telemetry roles where specified. Arial remains the body choice even in the serif families. On the Windows review machine, Arial, Georgia, Consolas, Yu Gothic, Microsoft YaHei, Malgun Gothic and Nirmala UI were installed. The shared fallback policy selects an appropriate whole-box face for supported scripts, with RTL direction for Arabic/Hebrew. The [font proof](../artifacts/phase-8-stage-d/sheets/fonts.png) includes native visible Japanese and Arabic sample headlines. Actual Office rendering remains dependent on installed fonts; verify metrics across platforms before distribution.

### Quality, checkpoints and freshness

All **33** legacy rules and the original fix/refinement contracts remain. Premium Quality uses the selected layout, material content, fit and role metadata, typed table rows and the declared bleed/overlay pairs. Deliberate underlays and protected photo content pass; incompatible positions, overlap, unavailable images, unsafe axes, overflow and omitted sources retain findings. New premium layouts do not grant automatic correction eligibility.

`stage-c.1` and both experimental theme versions remain available with their original definitions, rendering and golden tests. Legacy shapes and plan fingerprints follow their original route. Stage D records can coexist with either path. The existing experimental write gate is required to introduce or change pins. Normal editor revisions, named and automatic checkpoints, resolution at historical restore, source revisions and CAS-fenced generated artifacts preserve the exact policy/theme/layout version. The renderer identity does not hash the aggregate theme catalog and no automatic upgrade runs. Rolling back writers is distinct from deploying readers that cannot resolve new pins.

## Office and visual verification

The [artifact index](../artifacts/phase-8-stage-d/README.md) links 11 native theme decks (165 premium canvases), the 15-slide legacy comparator and the four-slide edge-case deck. Renders come from the actual workspace and desktop Office with the same saved slides. The compact workspace thumbnails are approximate summaries, not the render comparison.

The grayscale review uses a luminance transform on the actual Office output: compare the page structures, especially the docket vs. modular index, horizontal measurement strip vs. centered reveal, serif article vs. portrait collection, and expressive specimen vs. campaign ribbon. Palette is only one part of these identities. The sheets retain side-by-side chart and table positions, line breaks and source labels; Office spacing and antialiasing are not asserted pixel-identical to Chromium.

PowerPoint `16.0.20326.20318` ran all 13 slideshows. For each premium deck it read source text, chart values and native table cells. A disposable copy of each premium deck was edited (headline, native shape, native picture, table cell, and chart workbook), then saved and reopened. Package validation checked slide-local object IDs, chart/workbook relationships and package targets for each export. The [Office manifest](../artifacts/phase-8-stage-d/office-0.json) records no text boxes exceeding the script’s PowerPoint bounds tolerance across the 184 matched slides.

## Resource measurements

The [measurement manifest](../artifacts/phase-8-stage-d/measurements.json) records small, text-heavy, data-heavy, image-heavy and 60-slide mixed runs using a fresh process and the actual renderer worker. Timing includes native serialization and package verification. RSS is the process peak with one active worker. The Stage C 60-slide probe was **19.8 ms** median resolution, **825 ms** including export validation, **6.18 MiB** output, **202.4 MiB** peak RSS. Stage D fixtures differ in actual content and image placements, so results are comparative samples rather than a controlled performance delta. All samples remain under **512 KiB** per checkpoint, **1 MiB** per request, and **40 MiB** per export.

| Fixture | Median warm resolution | Worker render + validate | Request / checkpoint | PPTX | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small (5 slides) | 1.7 ms | 473 ms | 3.5 / 3.9 KiB | 0.50 MiB | 140.9 MiB |
| Text (24 slides) | 8.4 ms | 471 ms | 15.2 / 15.6 KiB | 0.32 MiB | 184.0 MiB |
| Data (24 slides) | 10.2 ms | 518 ms | 22.8 / 23.2 KiB | 0.83 MiB | 177.8 MiB |
| Image (24 slides) | 4.0 ms | 813 ms | 13.9 / 14.4 KiB | 8.96 MiB | 187.7 MiB |
| Mixed (60 slides) | 22.2 ms | 676 ms | 40.7 / 41.2 KiB | 3.08 MiB | 182.8 MiB |

## Tests and files

Pre-change regressions matched Stage C: Phase 7 **111/111**, Phase 6 **16/16**, smoke **422/422**, PPTX structure **144/144**, Stage C **8/8 server + 1/1 browser**, Quality **16/16**, history **2/2**, and homepage **17/17**. The most recent pre-change production build was Stage C’s passing build. The additional preflight build attempt raced the first registry edits and saw an unfinished import; the final production build passed. On a heavily parallel rerun, three existing Quality browser cases failed on time-sensitive waits or an undo assertion. All 16 passed when rerun separately, with no test changes. A Stage D geometry assertion exposed a closing-credit overlap during iteration; the final suite passes after the caption and picture were repositioned.

| Scope | Verification |
| --- | --- |
| Phase 7 and Phase 6 server | 111/111 and 16/16 |
| Backend smoke and legacy PPTX structure | 422/422 and 144/144 |
| Stage C | 8/8 server and 1/1 real-backend browser |
| Stage D | 15/15 server; live API/workspace/PPTX suite passed separately for each wave |
| Editor and Quality, history, homepage | 16/16, 2/2 and 17/17 |
| Existing Stage H and Stage I end-to-end | 1/1 each on production preview, local backend and mock provider |
| Production build and diff check | Pass |

| Area | New and modified files |
| --- | --- |
| Registry and resolution | `server/src/services/presentation/design/{designRegistry,designPins,designCatalog,designFit,resolveSlide}.js`, `design/premium/`, `design/assets/repair-lamp-mono-v1.png` |
| Rendering and Quality | `server/src/services/presentation/pptx/{pptxRenderer,resolvedSlidePptx}.js`, `server/src/services/presentation/quality/{qualityEngine,qualityLayout}.js`, `client/src/components/presentation/ResolvedElements.jsx`, `client/vite.config.js` |
| Tests | `server/test/phase8-stage-d*.test.mjs`, `server/test/stage-d-fixture.mjs`, `client/test/stage-d-review.test.mjs`, both package scripts |
| Docs and artifacts | `docs/PHASE_8_STAGE_D.md`, `docs/PHASE_8_ROADMAP.md`, `README.md`, `artifacts/phase-8-stage-d/` |

## Remaining limitations and Stage E

The premium design packages target tested versioned slide types and bounded content. Fitting uses conservative advance estimates; the local Office review is one Windows build and sample scripts. Long or dense material can move from the visible canvas into export notes with a notice; the slide is not automatically repaginated. The art slots use one pinned picture per slide; multi-picture compositions and private uploaded-image selection remain later work. Release enablement, multi-worker load, cross-platform fonts, and large heterogeneous asset collections need separate verification.

After review, Stage E should expand authored layout variants and explicit continuation/reflow policy, add content-aware comparison and sequence slots, and measure multiline typography and citations in denser examples. Keep the published Stage D versions pinned and characterize any new native overlap, crop, or override behavior before adding it.
