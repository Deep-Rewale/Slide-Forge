# Phase 8 Stage D — Editable premium deck review

[All eleven systems in color](sheets/system-color.png) · [Same slides in grayscale](sheets/system-grayscale.png) · [Legacy vs. premium](sheets/legacy-premium.png)

Every premium deck contains the **15 existing semantic slide types**, rendered from the same synthetic municipal repair brief. The charts use actual fixture values from [`pilot-log.csv`](pilot-log.csv). Pictures are the original SlideForge lamp or its grayscale derivative. The contact sheets are assembled from the workspace captures and the desktop PowerPoint PNG exports, not from Stage B mockups.

| Wave | Theme | Editable PowerPoint | Desktop all-type atlas | Full-size captures |
| --- | --- | --- | --- | --- |
| 1 | Boardroom | [PPTX](decks/boardroom.pptx) | [15-slide sheet](sheets/boardroom-atlas.png) | [Workspace](browser/boardroom/) · [Office](powerpoint/boardroom/) |
| 1 | Swiss Grid | [PPTX](decks/swiss-grid.pptx) | [15-slide sheet](sheets/swiss-grid-atlas.png) | [Workspace](browser/swiss-grid/) · [Office](powerpoint/swiss-grid/) |
| 1 | Data Intelligence | [PPTX](decks/data-intelligence.pptx) | [15-slide sheet](sheets/data-intelligence-atlas.png) | [Workspace](browser/data-intelligence/) · [Office](powerpoint/data-intelligence/) |
| 1 | Cinematic | [PPTX](decks/cinematic.pptx) | [15-slide sheet](sheets/cinematic-atlas.png) | [Workspace](browser/cinematic/) · [Office](powerpoint/cinematic/) |
| 2 | Venture | [PPTX](decks/venture.pptx) | [15-slide sheet](sheets/venture-atlas.png) | [Workspace](browser/venture/) · [Office](powerpoint/venture/) |
| 2 | Dispatch | [PPTX](decks/dispatch.pptx) | [15-slide sheet](sheets/dispatch-atlas.png) | [Workspace](browser/dispatch/) · [Office](powerpoint/dispatch/) |
| 2 | Research Folio | [PPTX](decks/research-folio.pptx) | [15-slide sheet](sheets/research-folio-atlas.png) | [Workspace](browser/research-folio/) · [Office](powerpoint/research-folio/) |
| 2 | Obsidian Systems | [PPTX](decks/obsidian-systems.pptx) | [15-slide sheet](sheets/obsidian-systems-atlas.png) | [Workspace](browser/obsidian-systems/) · [Office](powerpoint/obsidian-systems/) |
| 3 | Studio Pop | [PPTX](decks/studio-pop.pptx) | [15-slide sheet](sheets/studio-pop-atlas.png) | [Workspace](browser/studio-pop/) · [Office](powerpoint/studio-pop/) |
| 3 | Atelier | [PPTX](decks/atelier.pptx) | [15-slide sheet](sheets/atelier-atlas.png) | [Workspace](browser/atelier/) · [Office](powerpoint/atelier/) |
| 3 | Campaign Signal | [PPTX](decks/campaign-signal.pptx) | [15-slide sheet](sheets/campaign-signal-atlas.png) | [Workspace](browser/campaign-signal/) · [Office](powerpoint/campaign-signal/) |

- **By slide role:** [Covers](sheets/cover.png), [section dividers](sheets/section.png), [narrative](sheets/narrative.png), [charts and evidence](sheets/data-and-evidence.png), [native ledgers](sheets/native-ledgers.png), [conclusions](sheets/conclusion.png).
- **Matched renderer pairs:** [Wave 1](sheets/browser-office-1.png), [Wave 2](sheets/browser-office-2.png), [Wave 3](sheets/browser-office-3.png). Covers and evidence slides are paired in the sheets; all other captures are in the folders above.
- **Fallbacks:** [Editable proof deck](decks/fallback-proof.pptx), [missing image, mixed units, long copy and RTL](sheets/fallbacks.png), [font fallback samples](sheets/fonts.png). The complete dense text remains in the saved plan and slide notes.
- **Baseline:** [Same brief in Professional](decks/legacy-brief.pptx) and [the Stage A audit](../phase-8-stage-a/README.md).
- **Verification:** [Desktop PowerPoint manifest](office-0.json), API/preview manifests for [Wave 1](wave-1.json), [Wave 2](wave-2.json), and [Wave 3](wave-3.json), [resource measurements](measurements.json), [implementation and test report](../../docs/PHASE_8_STAGE_D.md).

## Reproduce

Run with local Node dependencies, the repository’s test MongoDB binary or `MONGOMS_SYSTEM_BINARY`, and Playwright Chromium. The application runs with an isolated test database and local storage. Artifact writing is explicit.

```powershell
Set-Location client
$env:SLIDEFORGE_STAGE_D_REVIEW = '../artifacts/phase-8-stage-d'
foreach ($wave in 1..3) {
  $env:SLIDEFORGE_STAGE_D_WAVE = "$wave"
  npm run test:stage-d
  if ($LASTEXITCODE) { throw "Wave $wave failed" }
}
Set-Location ..
& './artifacts/phase-8-stage-d/review-office.ps1' -VerifyEdits
& './artifacts/phase-8-stage-d/review-sheets.ps1'
node artifacts/phase-8-stage-d/measure.mjs
```

The Office script uses installed PowerPoint on Windows. It checks values, source text and native object types, runs the slideshows, probes text bounds and verifies native edits on a disposable copy of each premium deck.
