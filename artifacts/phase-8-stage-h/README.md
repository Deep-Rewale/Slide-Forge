# Stage H — Design recommendation review

Eight editable PowerPoints and 40 matched slide pairs were generated and downloaded by the actual SlideForge API and worker. AI examples use the configured **mock provider**. The preferred-theme and provider-fallback examples use deterministic selection. No live provider is represented.

| Review | Editable PowerPoint | Browser / Office comparison |
| --- | --- | --- |
| Corporate briefing: same source with standard and mock-selected design | [Standard](decks/corporate-standard.pptx) · [Mock-selected](decks/corporate-automatic.pptx) | [Matched slides](sheets/standard-vs-mock.png) |
| Financial report, explicit Research Folio and product catalogue | [Financial](decks/financial-automatic.pptx) · [Research](decks/research-preferred.pptx) · [Product](decks/product-automatic.pptx) | [Genre comparison](sheets/document-genres.png) |
| Authored chart, diagram, source picture and repeated layouts: before and after acceptance | [Before](decks/review-before.pptx) · [After](decks/review-after.pptx) | [Matched slides](sheets/review-before-after.png) |
| Design provider unavailable | [Deterministic fallback](decks/provider-fallback.pptx) | [Matched slides](sheets/provider-fallback.png) |

[Editor review](design-review.png) · [Recommendation and API export manifest](stage-h-all.json) · [Office checks](office.json) · [Resource measurements](measurements.json) · [20-point implementation report](../../docs/PHASE_8_STAGE_H.md).

Full-size slides are in `browser/<deck>/slide-NN.png` and `powerpoint/<deck>/slide-NN.png`. The startup, technical and campaign workflows appear in the manifest with generated artifact checksums. Source documents are original synthetic samples assembled by the test fixture.

To reproduce, run `npm run test:stage-h-design` in `client/` with `SLIDEFORGE_STAGE_H_REVIEW=../artifacts/phase-8-stage-h`. Then run `artifacts/phase-8-stage-e/review-office.ps1 -Profiles stage-h -Root artifacts/phase-8-stage-h -VerifyEdits` and `python artifacts/phase-8-stage-h/review-sheets.py` from the repository root.
