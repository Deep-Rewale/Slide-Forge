# SlideForge Phase 8 Stage A — baseline artifacts

Start with the [three-theme comparison](contact-sheets/theme-comparison.png) and [matched browser/Office comparison](contact-sheets/renderer-comparison.png). See the [audit](../../docs/PHASE_8_AUDIT.md) for analysis and the [roadmap](../../docs/PHASE_8_ROADMAP.md) for proposed changes.

## Baselines

| Presentation | Editable PPTX | Browser contact sheet | PowerPoint contact sheet |
| --- | --- | --- | --- |
| Corporate operating report | [Deck](decks/01-corporate.pptx) | [Browser](contact-sheets/01-corporate-browser.png) | [PowerPoint](contact-sheets/01-corporate-powerpoint.png) |
| Startup pitch | [Deck](decks/02-startup-pitch.pptx) | [Browser](contact-sheets/02-startup-pitch-browser.png) | [PowerPoint](contact-sheets/02-startup-pitch-powerpoint.png) |
| Financial analysis | [Deck](decks/03-financial-analysis.pptx) | [Browser](contact-sheets/03-financial-analysis-browser.png) | [PowerPoint](contact-sheets/03-financial-analysis-powerpoint.png) |
| Education | [Deck](decks/04-education.pptx) | [Browser](contact-sheets/04-education-browser.png) | [PowerPoint](contact-sheets/04-education-powerpoint.png) |
| Research | [Deck](decks/05-research.pptx) | [Browser](contact-sheets/05-research-browser.png) | [PowerPoint](contact-sheets/05-research-powerpoint.png) |
| Product overview | [Deck](decks/06-product-overview.pptx) | [Browser](contact-sheets/06-product-overview-browser.png) | [PowerPoint](contact-sheets/06-product-overview-powerpoint.png) |
| Marketing | [Deck](decks/07-marketing.pptx) | [Browser](contact-sheets/07-marketing-browser.png) | [PowerPoint](contact-sheets/07-marketing-powerpoint.png) |
| Text-heavy continuity playbook | [Deck](decks/08-text-heavy.pptx) | [Browser](contact-sheets/08-text-heavy-browser.png) | [PowerPoint](contact-sheets/08-text-heavy-powerpoint.png) |
| Data-heavy fulfillment analysis | [Deck](decks/09-data-heavy.pptx) | [Browser](contact-sheets/09-data-heavy-browser.png) | [PowerPoint](contact-sheets/09-data-heavy-powerpoint.png) |
| Atlas: Professional | [Deck](decks/atlas-professional.pptx) | [Browser](contact-sheets/atlas-professional-browser.png) | [PowerPoint](contact-sheets/atlas-professional-powerpoint.png) |
| Atlas: Minimal | [Deck](decks/atlas-minimal.pptx) | [Browser](contact-sheets/atlas-minimal-browser.png) | [PowerPoint](contact-sheets/atlas-minimal-powerpoint.png) |
| Atlas: Dark | [Deck](decks/atlas-dark.pptx) | [Browser](contact-sheets/atlas-dark-browser.png) | [PowerPoint](contact-sheets/atlas-dark-powerpoint.png) |

- `browser/<deck>/slide-NN.png`: 119 active-slide captures from the existing editor.
- `powerpoint/<deck>/slide-NN.png`: 119 960×540 native desktop PowerPoint slide exports.
- `contact-sheets/`: 24 complete deck sheets and two matched comparisons.
- `sources/`: original synthetic TXT, CSV, XLSX, DOCX, PDF and PNG inputs. The PNG illustrates a fictional product; it is uploaded source material.
- [`manifest.json`](manifest.json) and `metadata/<deck>.json`: saved plan, input formats, type order, local planning/export timings, package part counts, duplicate slide-local object IDs, and generation warnings. The saved plan JSON is in per-deck metadata. `notes` counts parts, not nonempty notes. Atlas plan JSON is identical across its three separately saved and exported theme choices.
- [`office-manifest.json`](office-manifest.json): desktop PowerPoint build and verified slide count/slideshow for each file. The baseline files are unedited exports. A separate corporate copy was used for the native edit and reopen check.

## Reproduction

From the repository root, with the existing production-build preview running on `127.0.0.1:4184`, local API/MongoDB and `mock` already configured:

```powershell
node artifacts/phase-8-stage-a/baselines.mjs
& './artifacts/phase-8-stage-a/review-images.ps1'
```

Set `SLIDEFORGE_AUDIT_PREVIEW` for another loopback preview port. The runner requires existing Node dependencies and Playwright Chromium. It creates a new local audit account/project and overwrites this directory's named captures and manifests unless `SLIDEFORGE_AUDIT_OUTPUT` points to a separate folder. The second command uses installed Windows PowerPoint via COM and System.Drawing; when using a separate output folder, run a copy of `review-images.ps1` from that folder. `-SkipOffice` regenerates the individual browser contact sheets without Office. These utilities are outside the app and do not change its configuration or schemas. Results are local and use `mock-1`; this is not real-provider or multi-platform Office verification.
