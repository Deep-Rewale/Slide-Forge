# Phase 8 Stage F — Charts, diagrams and infographics

**Implemented locally.** Stage F adds versioned visualization inputs, native PowerPoint charts, and bounded editable compositions to the eleven approved themes. [Review decks, source manifests and browser/Office comparisons](../artifacts/phase-8-stage-f/README.md).

## Pre-implementation audit

Reviewed the [Phase 8 audit](PHASE_8_AUDIT.md), [roadmap](PHASE_8_ROADMAP.md), [approved specifications](PHASE_8_THEME_SPECIFICATIONS.md), [Stage C resolution and publication contracts](PHASE_8_STAGE_C.md), [Stage D](PHASE_8_STAGE_D.md), [D.1 typography/theme refinements](PHASE_8_STAGE_D_REFINEMENT.md), and [Stage E layout and continuation tests](PHASE_8_STAGE_E.md). The [existing design references](PHASE_8_DESIGN_RESEARCH.md#data-visualization-design-directions) establish the distinct roles of evidence charts, financial reconciliation, figure annotations, and ordered diagrams. No new template research or assets were needed.

The reusable parts were the existing chart and table schema and verified source binding, Stage E protected boxes and preview/accept/undo flow, D.1 typography and style tokens, one resolved scene for browser and PowerPoint, and the existing package and native ID validators. The unchanged server baseline passed Phase 7 **111/111**, Phase 6 **16/16**, smoke **422/422**, PPTX structure **144/144**, and Stages C/D–D.1/E **8/8**, **18/18**, **6/6**. The Stage E report records the existing editor, Quality and live baselines.

The installed PptxGenJS **4.0.1** exposes the categorical, polar, XY and multi-chart APIs, series options, embedded worksheet writer, manual plot geometry and axes options. It has no supported modern waterfall/funnel constructor. Its categorical worksheet writer’s truthiness check loses numeric zero; the Stage F adapter supplies a truthy zero spelling that is written as a numeric cell, with real null cells remaining blank. The `outEnd` label-position setting is invalid on stacked and line portions; initial packages passed ZIP/XML checks but Office rejected them. Stage F supplies position only on eligible label-bearing charts. It uses no OOXML postprocessing beyond SlideForge’s existing native object-ID handling.

## Final report

1. **Native chart types.** Bar, column, grouped bar/column, stacked bar/column, line, area, pie, doughnut, scatter, and same-unit column/line combination. All use native chart objects and editable embedded workbooks. Combination has one shared value scale. Secondary-axis requests are reported as unsupported and retain original data in a ledger.
2. **Premium styling.** Approved D.1 palette, font faces and theme-specific grid colors, contrasting series/fields, controlled bar gaps, zero-baseline magnitude axes and labels fitted to plot size. The SVG and Office chart use the same explicit bounds, data and scale. For small single-series charts an author can request direct value labels and can highlight valid categories by name and color. Axis geometry, legend packing, bar rendering and antialiasing are native-application differences.
3. **Financial examples.** Revenue by period, grouped budget/actual, same-unit actual/forecast combination, profit-and-loss table, reconciliation with explicit continuation, and signed bridge. The bridge is an **editable emulation**: one scale, original signed amounts and explicit opening/closing values. It calculates intermediate positions only after reconciliation. It is not an Excel waterfall object.
4. **Editable diagram families.** Horizontal and vertical procedures, input/decision/output, bounded single-root workflow, explicit four-edge cycle, and single-parent hierarchy. Only supplied connections get arrows. Nodes have stable semantic IDs, role labels and native editable text; relationship IDs and directed endpoints survive resolution.
5. **Timelines and roadmaps.** Horizontal or vertical timelines and explicit lanes. ISO dates are preserved with actual/planned/estimated qualifiers; supplied timelines must agree with authored order. Equal spacing signals order without claiming an elapsed interval. Roadmaps require named lanes and do not draw dependencies from lane order.
6. **Funnels and matrices.** Funnel widths are linearly proportional to nonnegative stage counts, and the nested display requires an explicit common cohort and nonincreasing stage values. Labeled percentages of the first stage are calculated only in that case. Other counts use independent bars. SWOT requires explicit four-way classifications. Comparison, decision, risk and priority use native tables; risk/priority axes must be supplied or the neutral table is disclosed.
7. **Infographic components.** Numbered fact panels, ordered stages, chart/ledger evidence pairings, input/output diagrams, signed financial bridges, proportionate bars, four-region SWOT, and KPI hero/strip with labeled baseline, period and basis. Optional target progress and subtraction are explicit derived values; the operand values remain saved. The intake dashboard combines existing Stage E labeled KPIs with a Stage F plot and a native ledger.
8. **Data integrity.** Stage F uses canonical `chartData`, `tableData`, evidence units, and slide citations already verified by the API. Scientific qualifiers can be carried in an authored note; no error bars or inferred uncertainty. Mixed or missing units, absent time order, invalid whole/denominator, inaccessible fit and unresolved relationships produce explicit diagnostics. Exact input values, category/series names, negatives, decimals and blanks remain in the saved plan/workbook or in the fallback. The edited PPTX is review output; editing it does not change its source data in SlideForge.
9. **Theme compatibility.** All eleven themes reuse one engine. Chart/ledger formats run in eligible Stage E evidence families; structured components use a new immutable `f-<theme>-visual@1` frame that reuses the approved theme geometry and tokens. There are no new theme versions. The atlas deliberately exercises every theme and includes a same-data Stage E/F control.
10. **PowerPoint desktop.** PowerPoint **16.0.20326.20440** opened six decks and rendered all **41** slides without a repair warning. The [Office manifest](../artifacts/phase-8-stage-f/office.json) records slideshow playback, **17** chart workbooks opened via Edit Data, **9** native tables, **14** native directed lines and save/reopen on disposable copies. The atlas checks an edit for each chart presentation, including scatter and column/line combination. Workbook checks include negative decimals, zero, and a missing entry. Full-size visual review caught a crowded native combination legend and low-contrast pie labels; the adapter now reserves a larger legend band and uses contrast-checked direct labels or a labeled value rail.
11. **Editable decks.** Native atlas, financial examples, KPI dashboard examples, workflows and hierarchy, timelines and evidence infographics, and funnels/matrices. The finance deck includes the native reconciliation pages after explicitly applying the existing Stage E continuation proposal through the UI.
12. **Visual comparisons.** [Review index](../artifacts/phase-8-stage-f/README.md) links paired full-resolution captures and compact sheets, including Stage E/F on the same data in the same theme. Native Office legends and text can differ from Chromium; these are matched content/geometry checks, not pixel equality claims.
13. **Quality.** All 33 existing rule IDs remain. The resolved scene provides invalid selection, missing labels, unreadable plots, invalid relationships, clipping, overlap and citation findings. Native tables are checked with their actual cells. Automatic fixes and AI refinement keep their approved scopes.
14. **Legacy compatibility.** The optional `visualization` envelope is explicitly versioned and only admitted under the existing experimental write gate. Slides without it resolve by the previous rules. Historical revisions are retained, and the exact saved design input remains the source of the export identity. Tests cover a denied upgrade without staling the old export, stale download refusal, obsolete worker deletion after storage, restore with writes disabled, and source-revision invalidation.
15. **Performance.** The 24- and 60-slide profiles cover charts, tables and shapes; measured results are below. No scene, workbook or image bytes are persisted in plans/checkpoints. Existing limits remain **1 MiB request / 512 KiB checkpoint / 40 MiB PPTX / 60 edited slides by default**.
16. **Regressions.** Dedicated unit, package, and authenticated workspace/API tests cover data, fit, semantics, native IDs and save/restore. See below for regression results and any reruns.
17. **Known limitations.** No enabled secondary axes, native waterfall/funnel, arbitrary graph positioning, detached asset libraries, temporal interpolation, or automatic chart/theme choices. Chart evidence is bounded to three readable series and ten categories, with tighter limits for specific forms. Scatter has one Y series; modern Office-independent chart repair is not attempted. Table group labels are separate native text spans above unmerged editable cells. Relationships are editable lines with arrowheads and stable logical endpoints, not dynamically glued PowerPoint routing. Dense chart or graph content can fall back to notes if it cannot fit a readable ledger.
18. **Stage G handoff.** Visualization inputs, bounds, crop/asset separation, geometry, ID targeting, and source/worker fences are available to later stages. Stage G has not started. Stage J includes outstanding Stage E visual review.

## Eligibility and fallback matrix

| Input or request | Eligibility / fallback |
| --- | --- |
| Named categorical observations with matching units | Bar/column; two or more comparable series can group. |
| Typed additive components | Stack only with explicit common scope and matching units/basis; the scale covers separate signed sums. |
| Ordered trend | Line and same-axis combination require explicit time order; a single nonnegative complete series qualifies for area. |
| Pie or doughnut | One positive complete series, two to five categories, and explicitly reconciled common whole. |
| Scatter | Complete paired numeric X/Y with X label/unit, readable axis budgets, and distinct X coordinates. |
| Mixed units, secondary axis, unsafe selection | Same-layout or eligible fallback native ledger with original series headers, units and source; overflowing ledger is disclosed. |
| Invalid edge, cycle, hierarchy or date order | Neutral native ledger when it fits. Original structured inputs remain accessible in notes. |
| Invalid funnel / bridge / progress | Independent labeled bars / unreconciled ledger / baseline and actual shown without derived progress. |
| Table exceeds readable capacity | Stage E preview and explicit continuation, with cells and repeated headers unchanged. |

## Verification and resource samples

See the [machine-readable measurements](../artifacts/phase-8-stage-f/measurements.json) for request, checkpoint, and output bytes, warm resolution, worker generation/validation and fresh-process peak RSS. Verification uses the real API/worker path and separate disposable Office edit copies.

| Regression | Outcome |
| --- | --- |
| Server Phase 6 and 7 | 16/16 and 111/111 |
| Backend smoke and existing PPTX inspection | 422/422 and 144/144 |
| Server Stage C, D/D.1, E, F | 8/8, 18/18, 6/6, 6/6 |
| Browser Stage C and default Stage D | 1/1 each |
| Browser D.1 and E regression profiles | Four D.1 profiles and all three E profiles passed |
| Browser Quality, history and homepage | 16/16, 2/2, 17/17 |
| Stage F authenticated workspace and native worker | All six decks, including reviewed table continuation and restored revision |
| Live Phase 7 H/I workflows | 1/1 each |
| Production build and `git diff --check` | Passed |

An initial artifact capture overlapped another browser job and timed out waiting for the live canvas; the unchanged workspace assertion passed in the completed rerun. Desktop replay identified a separate, intermittent Excel `Class not registered` activation error. The Office verification starts Excel explicitly and retains a workbook during the automation run; it never treats a ZIP or worksheet inspection as a substitute for the desktop Edit Data trial.

Local Node 22 on Windows. Resolution is the median of ten warm whole-deck runs; worker time includes startup and package validation. RSS is peak for the benchmark process and its worker.

| Fixture | Slides | Median resolve | Worker | Request bytes | Checkpoint bytes | PPTX bytes | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Native atlas | 13 | 37.5 ms | 832 ms | 13,928 | 14,371 | 477,785 | 197.6 MiB |
| Visualization mix | 24 | 60.8 ms | 1,018 ms | 25,304 | 25,747 | 687,434 | 203.6 MiB |
| Mixed presentation | 60 | 173.8 ms | 1,173 ms | 63,261 | 63,704 | 1,722,324 | 248.5 MiB |
