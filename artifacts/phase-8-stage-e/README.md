# Stage E — editable PowerPoint review

These decks were saved through the editor API and rendered by the normal export worker. The download and manifest record the saved revision. The repair-pilot figures and genre narratives are synthetic. The drawings are original fixture illustrations; publisher and supplied benchmark images are research material, not bundled assets.

## Start here

| Deck | Editable PowerPoint | Browser / PowerPoint comparisons |
| --- | --- | --- |
| The 24 composition families | [Family atlas](decks/family-atlas.pptx) | [1–8](sheets/family-atlas-1.png) · [9–16](sheets/family-atlas-2.png) · [17–24](sheets/family-atlas-3.png) |
| Dense original | [Original seven slides](decks/dense-original.pptx) | [Matched renders](sheets/dense-original.png) |
| Continuation accepted in the editor | [Eleven slides](decks/dense-continuation.pptx) | [First eight](sheets/dense-continuation-1.png) · [Last three](sheets/dense-continuation-2.png) |
| Missing art, unsupported chart, missing roles, and a retained placement | [Fallback proof](decks/composition-fallbacks.pptx) | [Matched renders](sheets/composition-fallbacks.png) |

[Controlled comparison in color](sheets/system-color.png) · [Grayscale](sheets/system-grayscale.png) · [Composition review](composition-review.png) · [Continuation preview](continuation-review.png) · [Stage E implementation and verification](../../docs/PHASE_8_STAGE_E.md)

## All eleven themes

The pilot retains the same fifteen semantic slides in each theme. The D.1/E sheet compares the same slot in the two PowerPoint decks. The genre sequence pairs the approved D.1 signature plates with Stage E reading and evidence treatments. Its sample content is specific to each theme, with a source CSV next to this index.

| Theme | Editable control | D.1 / E · all 15 slides | Stage B / D.1 / E | Editable genre | Genre sheet |
| --- | --- | --- | --- | --- | --- |
| Boardroom | [PPTX](decks/boardroom.pptx) | [Comparison](sheets/boardroom-comparison.png) | [Progression](sheets/boardroom-progression.png) | [Strategy PPTX](decks/boardroom-genre.pptx) | [Sequence](sheets/boardroom-genre.png) |
| Swiss Grid | [PPTX](decks/swiss-grid.pptx) | [Comparison](sheets/swiss-grid-comparison.png) | [Progression](sheets/swiss-grid-progression.png) | [Grid study PPTX](decks/swiss-grid-genre.pptx) | [Sequence](sheets/swiss-grid-genre.png) |
| Data Intelligence | [PPTX](decks/data-intelligence.pptx) | [Comparison](sheets/data-intelligence-comparison.png) | [Progression](sheets/data-intelligence-progression.png) | [Margin analysis PPTX](decks/data-intelligence-genre.pptx) | [Sequence](sheets/data-intelligence-genre.png) |
| Cinematic | [PPTX](decks/cinematic.pptx) | [Comparison](sheets/cinematic-comparison.png) | [Progression](sheets/cinematic-progression.png) | [Desk-light launch PPTX](decks/cinematic-genre.pptx) | [Sequence](sheets/cinematic-genre.png) |
| Venture | [PPTX](decks/venture.pptx) | [Comparison](sheets/venture-comparison.png) | [Progression](sheets/venture-progression.png) | [Seed brief PPTX](decks/venture-genre.pptx) | [Sequence](sheets/venture-genre.png) |
| Dispatch | [PPTX](decks/dispatch.pptx) | [Comparison](sheets/dispatch-comparison.png) | [Progression](sheets/dispatch-progression.png) | [Waterfront editorial PPTX](decks/dispatch-genre.pptx) | [Sequence](sheets/dispatch-genre.png) |
| Research Folio | [PPTX](decks/research-folio.pptx) | [Comparison](sheets/research-folio-comparison.png) | [Progression](sheets/research-folio-progression.png) | [Field methods PPTX](decks/research-folio-genre.pptx) | [Sequence](sheets/research-folio-genre.png) |
| Obsidian Systems | [PPTX](decks/obsidian-systems.pptx) | [Comparison](sheets/obsidian-systems-comparison.png) | [Progression](sheets/obsidian-systems-progression.png) | [Architecture PPTX](decks/obsidian-systems-genre.pptx) | [Sequence](sheets/obsidian-systems-genre.png) |
| Studio Pop | [PPTX](decks/studio-pop.pptx) | [Comparison](sheets/studio-pop-comparison.png) | [Progression](sheets/studio-pop-progression.png) | [Print portfolio PPTX](decks/studio-pop-genre.pptx) | [Sequence](sheets/studio-pop-genre.png) |
| Atelier | [PPTX](decks/atelier.pptx) | [Comparison](sheets/atelier-comparison.png) | [Progression](sheets/atelier-progression.png) | [Clay collection PPTX](decks/atelier-genre.pptx) | [Sequence](sheets/atelier-genre.png) |
| Campaign Signal | [PPTX](decks/campaign-signal.pptx) | [Comparison](sheets/campaign-signal-comparison.png) | [Progression](sheets/campaign-signal-progression.png) | [Daybreak campaign PPTX](decks/campaign-signal-genre.pptx) | [Sequence](sheets/campaign-signal-genre.png) |

Full-size matched captures are at `browser/<deck>/slide-NN.png` and `powerpoint/<deck>/slide-NN.png`. See the [control](stage-e-common-all.json), [genre](stage-e-genre-all.json), and [proof](stage-e-proofs-all.json) manifests for effective layouts, native object names, values, and citations. The [Office manifest](office.json) records desktop renders, slideshows and disposable edit/save/reopen trials. The [measurements](measurements.json) were run separately from Office.

## Reproduce

From `client/`, set `SLIDEFORGE_STAGE_D_REVIEW=../artifacts/phase-8-stage-e` and run `npm run test:stage-d` once for each `SLIDEFORGE_STAGE_D_PROFILE`: `stage-e-common`, `stage-e-genre`, `stage-e-proofs`. Use the local `server/.mongodb/bin/mongod.exe` on this Windows setup. Run `review-office.ps1 -VerifyEdits` in PowerShell with the listed fonts installed, then `python review-sheets.py` with Pillow and Segoe UI. Finish generating the downloads before opening them in Office to avoid file-lock conflicts. Run the measurement script from the repository root with `SLIDEFORGE_STAGE_D_PROFILE=stage-e`: `node artifacts/phase-8-stage-d/measure.mjs`.

Typography uses the [D.1 font bundle and license notices](../phase-8-stage-d-refinement/README.md); the PPTX files do not embed fonts. Review the editable files in desktop PowerPoint for the intended playback.
