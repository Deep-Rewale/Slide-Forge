# Stage G — Source picture review

These are native, editable PowerPoint decks created with the SlideForge API and worker. The fixtures use seven [original synthetic inputs](sources/) and cover all eleven premium themes.

| Review | Editable deck | Matched workspace / Office |
| --- | --- | --- |
| Product catalogue, portrait, transparent image and creative diptychs | [PPTX](decks/product-catalogue.pptx) | [Review sheet](sheets/product-catalogue.png) |
| PDF and Word figures, technical before/after and XLSX chart plus picture | [PPTX](decks/document-figures-and-technical.pptx) | [Review sheet](sheets/document-figures-and-technical.png) |
| Full-bleed, contain versus focal crop, and deliberate no-image fallback | [PPTX](decks/editorial-and-cinematic.pptx) | [Review sheet](sheets/editorial-and-cinematic.png) |

[Source picture editor](picture-editor.png) · [API artifact manifest](stage-g-all.json) · [Desktop verification](office.json) · [Export and preview measurements](measurements.json) · [Ingestion measurements](ingestion.json) · [Implementation report](../../docs/PHASE_8_STAGE_G.md).

Full-size renders are in `browser/<deck>/slide-NN.png` and `powerpoint/<deck>/slide-NN.png`. Use the [approved D.1 fonts](../phase-8-stage-d-refinement/README.md) for matching layout. The decks do not embed fonts.

To reproduce, set `SLIDEFORGE_STAGE_D_PROFILE=stage-g` and `SLIDEFORGE_STAGE_D_REVIEW=../artifacts/phase-8-stage-g` in `client/`, then run `npm run test:stage-d`. From the repository root, run `artifacts/phase-8-stage-e/review-office.ps1 -Profiles stage-g -Root artifacts/phase-8-stage-g -VerifyEdits`, `python artifacts/phase-8-stage-g/review-sheets.py` with Pillow, and `node artifacts/phase-8-stage-g/measure-ingest.mjs`.
