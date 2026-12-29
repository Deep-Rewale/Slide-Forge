# Stage F visualization review

Editable files saved through the normal revisioned API, rendered by the PowerPoint worker, and downloaded with their exact export identities. Values, reporting labels and operational examples are synthetic fixture inputs. Charts include embedded Excel workbooks; bridge bars, funnel widths and structured diagrams are native editable shapes and text.

| Deck | Editable file | Browser / desktop PowerPoint |
| --- | --- | --- |
| Native chart atlas across all eleven themes | [PPTX](decks/native-chart-atlas.pptx) | [Charts 1–7](sheets/native-chart-atlas-1.png) · [Charts 8–13](sheets/native-chart-atlas-2.png) |
| Financial comparisons, bridge, mixed units and continued ledger | [PPTX](decks/finance.pptx) | [Evidence](sheets/finance-1.png) · [Continuation](sheets/finance-2.png) |
| Isolated and grouped metrics, derived progress, and forecast | [PPTX](decks/kpi-dashboard.pptx) | [Comparison](sheets/kpi-dashboard.png) |
| Horizontal and vertical processes, branching, cycle and hierarchy | [PPTX](decks/workflows-and-hierarchy.pptx) | [Comparison](sheets/workflows-and-hierarchy.png) |
| Timelines, lane roadmap and evidence infographic | [PPTX](decks/timelines-and-infographics.pptx) | [Comparison](sheets/timelines-and-infographics.png) |
| Nested funnel, independent bars, SWOT, feature and risk matrix | [PPTX](decks/funnels-and-matrices.pptx) | [Comparison](sheets/funnels-and-matrices.png) |

[Same-data Stage E / F comparison](sheets/stage-e-vs-stage-f.png) · [Continuation review in the workspace](continuation-review.png) · [Synthetic fixture values](visualization-fixtures.csv) · [Desktop verification](office.json) · [API/worker manifest](stage-f-all.json) · [Measurements](measurements.json) · [Implementation report and fallback matrix](../../docs/PHASE_8_STAGE_F.md)

Full-resolution captures: `browser/<deck>/slide-NN.png` and `powerpoint/<deck>/slide-NN.png`. The [approved D.1 font bundle](../phase-8-stage-d-refinement/README.md) applies; fonts are not embedded in the PPTX.

## Reproduce

1. In `client/`, set `SLIDEFORGE_STAGE_D_PROFILE=stage-f` and `SLIDEFORGE_STAGE_D_REVIEW=../artifacts/phase-8-stage-f`; run `npm run test:stage-d`. Use the local `server/.mongodb/bin/mongod.exe` on Windows.
2. From the repo root, in PowerShell run `artifacts/phase-8-stage-e/review-office.ps1 -Profiles stage-f -Root artifacts/phase-8-stage-f -VerifyEdits`. This uses the installed desktop PowerPoint and Excel. Run `python artifacts/phase-8-stage-f/review-sheets.py` with Pillow for the sheets.
3. From the root, set `SLIDEFORGE_STAGE_D_PROFILE=stage-f` and run `node artifacts/phase-8-stage-d/measure.mjs`.
