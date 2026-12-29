# Stage D.1 — Editable theme review

Use the [six-role color comparison](sheets/system-color.png) and [the same slides in grayscale](sheets/system-grayscale.png) to review composition independently of content or palette. Each **repair-pilot** and **genre** deck is an editable, 15-slide SlideForge API/worker export. Genre briefs and data are synthetic.

The open-font editions use static licensed faces. The [Office font bundle](office-fonts.zip) contains the exact desktop cuts and their licenses; install them before opening on a different machine. The fonts are not embedded. The portable examples below use explicit alternate font pins.

| Theme | Revised repair-pilot deck | Synthetic genre deck | Stage B study → Stage D → refined | Full-size Office / browser |
| --- | --- | --- | --- | --- |
| Boardroom | [PPTX](decks/boardroom.pptx) | [Portfolio strategy](decks/boardroom-genre.pptx) | [Progression](sheets/boardroom-progression.png) | [Office](powerpoint/boardroom/) / [Browser](browser/boardroom/) |
| Swiss Grid | [PPTX](decks/swiss-grid.pptx) | [A brief on order](decks/swiss-grid-genre.pptx) | [Progression](sheets/swiss-grid-progression.png) | [Office](powerpoint/swiss-grid/) / [Browser](browser/swiss-grid/) |
| Data Intelligence | [PPTX](decks/data-intelligence.pptx) | [A margin for error](decks/data-intelligence-genre.pptx) | [Progression](sheets/data-intelligence-progression.png) | [Office](powerpoint/data-intelligence/) / [Browser](browser/data-intelligence/) |
| Cinematic | [PPTX](decks/cinematic.pptx) | [Meet Halo](decks/cinematic-genre.pptx) | [Progression](sheets/cinematic-progression.png) | [Office](powerpoint/cinematic/) / [Browser](browser/cinematic/) |
| Venture | [PPTX](decks/venture.pptx) | [Capacity on demand](decks/venture-genre.pptx) | [Progression](sheets/venture-progression.png) | [Office](powerpoint/venture/) / [Browser](browser/venture/) |
| Dispatch | [PPTX](decks/dispatch.pptx) | [The Salt Yard](decks/dispatch-genre.pptx) | [Progression](sheets/dispatch-progression.png) | [Office](powerpoint/dispatch/) / [Browser](browser/dispatch/) |
| Research Folio | [PPTX](decks/research-folio.pptx) | [Under the canopy](decks/research-folio-genre.pptx) | [Progression](sheets/research-folio-progression.png) | [Office](powerpoint/research-folio/) / [Browser](browser/research-folio/) |
| Obsidian Systems | [PPTX](decks/obsidian-systems.pptx) | [The relay boundary](decks/obsidian-systems-genre.pptx) | [Progression](sheets/obsidian-systems-progression.png) | [Office](powerpoint/obsidian-systems/) / [Browser](browser/obsidian-systems/) |
| Studio Pop | [PPTX](decks/studio-pop.pptx) | [Objects in play](decks/studio-pop-genre.pptx) | [Progression](sheets/studio-pop-progression.png) | [Office](powerpoint/studio-pop/) / [Browser](browser/studio-pop/) |
| Atelier | [PPTX](decks/atelier.pptx) | [Terra](decks/atelier-genre.pptx) | [Progression](sheets/atelier-progression.png) | [Office](powerpoint/atelier/) / [Browser](browser/atelier/) |
| Campaign Signal | [PPTX](decks/campaign-signal.pptx) | [Get out early](decks/campaign-signal-genre.pptx) | [Progression](sheets/campaign-signal-progression.png) | [Office](powerpoint/campaign-signal/) / [Browser](browser/campaign-signal/) |

- **Role sheets:** [covers](sheets/cover.png), [sections](sheets/section.png), [narrative](sheets/narrative.png), [evidence](sheets/evidence.png), [images](sheets/image.png), [closes](sheets/conclusion.png). The [sheets directory](sheets/) also contains the 15-slide atlases of every common and genre deck and the [genre overview](sheets/genre-overview.png).
- **Matched renderers:** [Group 1](sheets/browser-office-1.png), [Group 2](sheets/browser-office-2.png), [Group 3](sheets/browser-office-3.png). Original browser PNGs for all 15 slides of every deck are in [`browser/`](browser/); 1920×1080 PowerPoint PNGs are in [`powerpoint/`](powerpoint/). Genre decks and renders use the `-genre` suffix.
- **Typography:** [Stage D vs. static faces](sheets/typography.png) · [Static vs. portable](sheets/portable-fonts.png) · Portable editable examples: [Studio Pop](decks/studio-pop-portable.pptx), [Atelier](decks/atelier-portable.pptx), [Campaign Signal](decks/campaign-signal-portable.pptx).
- **Fallbacks:** [Editable four-slide proof](decks/fallback-proof.pptx) · [Office captures](powerpoint/fallback-proof/) for the deliberately image-free intertitle, mixed-unit ledger, dense Japanese slide and Arabic divider.
- **Verification:** [Office](office.json) · [Actual Office font usage](office-font-faces.json) · [Common API manifest](refinement-all.json) · [Genre API manifest](genre-all.json) · [Portable API manifest](portable-3.json) · [Measurements](measurements.json) · [Technical report](../../docs/PHASE_8_STAGE_D_REFINEMENT.md).

The progression sheets use the original, permitted Stage B analytical studies for the reference column. Publisher pages and user-supplied artwork were inspected as references; they are not redistributed.

## Reproduce the review

With the local MongoDB test binary, installed Office fonts and Playwright Chromium, run from `client/`:

```powershell
$env:SLIDEFORGE_STAGE_D_REVIEW = '../artifacts/phase-8-stage-d-refinement'
foreach ($profile in @('refinement','genre','fallback','portable')) {
    $env:SLIDEFORGE_STAGE_D_PROFILE = $profile
    if ($profile -eq 'portable') { $env:SLIDEFORGE_STAGE_D_WAVE = '3' }
    npm run test:stage-d
    if ($LASTEXITCODE) { throw "$profile review failed" }
}
Set-Location ..
$root = (Resolve-Path './artifacts/phase-8-stage-d-refinement').Path
$pdf = "$env:LOCALAPPDATA/Temp/opencode/refinement-pdf"
& './artifacts/phase-8-stage-d/review-office.ps1' -Root $root -Width 1920 -VerifyEdits `
    -Manifests 'refinement-all.json','genre-all.json','portable-3.json','fallback-all.json' -Report 'office.json' -FontProofDirectory $pdf
python "$root/verify-fonts.py" $pdf
python "$root/review-sheets.py"
$env:SLIDEFORGE_STAGE_D_PROFILE = 'refinement'
node artifacts/phase-8-stage-d/measure.mjs
```

The optional sheet and font-proof scripts use Pillow and PyMuPDF. The app and native export have no Python dependency.
