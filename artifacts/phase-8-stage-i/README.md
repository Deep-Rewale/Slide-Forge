# Phase 8 Stage I review package

[Implementation report](../../docs/PHASE_8_STAGE_I.md) · [Roadmap](../../docs/PHASE_8_ROADMAP.md)

## Production client

- [Theme gallery](theme-gallery.png) · [Side-by-side theme comparison](theme-comparison.png) · [Mobile gallery](theme-gallery-mobile.png)
- [Editor Design panel](design-panel.png) · [Before/apply preview with typography, accent and density](design-preview.png)
- [Matched browser and PowerPoint evidence slides, before and after customization](native-before-after.png)

## Editable PowerPoint examples

| Example | Download | Rendered slides |
| --- | --- | ---: |
| Standard palette applied through review | [Dark](decks/standard-dark.pptx) | 5 |
| Manually selected premium theme with content-led and compact preferences | [Research Folio](decks/preferred-research.pptx) | 4 |
| Automatic mock AI design with an image-led preference | [Automatic premium](decks/automatic-premium.pptx) | 4 |
| Native evidence before review | [Original evidence](decks/native-before.pptx) | 5 |
| Same evidence after a layout change, approved variations, and a Swiss Grid theme switch | [Customized evidence](decks/native-customized.pptx) | 5 |

The 23 matched images are in [`browser/`](browser) and [`powerpoint/`](powerpoint), with page numbers matching the decks. The [export manifest](stage-i-all.json) records checksums, exact native objects and PowerPoint token expectations. [Office checks](office.json) record edit/save/reopen and slideshow results. [Measurements](measurements.json) records the production build timings and the 60-slide switch sample.
