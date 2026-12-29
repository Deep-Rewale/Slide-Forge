# Stage C — Editable fixture review

[Download the editable opt-in PPTX](decks/opt-in-fixtures.pptx) · [Browser and desktop PowerPoint](browser-office.png) · [Legacy vs. opt-in layout](before-after.png) · [Legacy native ID repair](legacy-id-regression.png)

These are SlideForge workspace captures and native PowerPoint slides from the regular API, worker and download pipeline. They use the synthetic repair pilot from the Stage B studies and the original SlideForge lamp illustration.

| Slide | Browser | Desktop PowerPoint |
| --- | --- | --- |
| 1 · Cinematic reveal and focal crop | [PNG](browser/opt-in-fixtures/slide-1.png) | [PNG](powerpoint/opt-in-fixtures/slide-1.png) |
| 2 · Data Intelligence native plot, ledger, units and citation | [PNG](browser/opt-in-fixtures/slide-2.png) | [PNG](powerpoint/opt-in-fixtures/slide-2.png) |
| 3 · Cinematic intertitle without an image | [PNG](browser/opt-in-fixtures/slide-3.png) | [PNG](powerpoint/opt-in-fixtures/slide-3.png) |
| 4 · Mixed-unit fallback: separate literal values, no shared scale | [PNG](browser/opt-in-fixtures/slide-4.png) | [PNG](powerpoint/opt-in-fixtures/slide-4.png) |
| 5 · Legacy conclusion in the mixed deck | [PNG](browser/opt-in-fixtures/slide-5.png) | [PNG](powerpoint/opt-in-fixtures/slide-5.png) |

Also available: [same brief exported without design pins](decks/legacy-brief.pptx), [Stage A corporate deck with only object IDs corrected](decks/corporate-ids-corrected.pptx), [before/after IDs for the affected table slide](legacy-object-ids.json), and the [synthetic source CSV](pilot-log.csv). The legacy mixed-units chart in the before/after sheet illustrates why typed units require a separate path; it is not a recommended way to compare the measures.

[Browser manifest](browser-manifest.json) · [Office manifest](office-manifest.json) · [Resource measurements](demos-metrics.json) · [Implementation notes](../../docs/PHASE_8_STAGE_C.md)

PowerPoint **16.0.20326.20318** opened both review decks normally and reached the last slide in slideshow. The workbook and numeric values `38, 45, 54, 62`, the visible `62` table cell and the source name were checked in Office. On a disposable copy the headline and table cell were edited, the image was moved, and the workbook value was changed to `64`. All edits survived save and reopen. Fresh desktop exports of the original and corrected Stage A table slide have the same PNG hash. The supplied PPTX decks are the original unedited review outputs.

## Reproduce locally

With existing dependencies, local test MongoDB and Playwright Chromium, run from the repository root:

```powershell
Set-Location client
$env:SLIDEFORGE_STAGE_C_REVIEW = '../artifacts/phase-8-stage-c'
npm run test:stage-c
Set-Location ..
node artifacts/phase-8-stage-c/measure.mjs
& './artifacts/phase-8-stage-c/review-office.ps1'
& './artifacts/phase-8-stage-c/review-sheets.ps1'
```

The review variable opts in to writing the named artifacts. The client test uses an isolated backend and does not edit your saved presentations. The last two steps use desktop PowerPoint and System.Drawing on Windows.
