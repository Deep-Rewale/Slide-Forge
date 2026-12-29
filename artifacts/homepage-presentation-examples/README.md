# SlideForge · Presentation examples

[Play the reel locally](http://localhost:5173/#examples) · [Jump to the decks](http://localhost:5173/#example-decks)

The existing reel, six featured decks, two additional decks and two-slide dialog remain in place. Each comparison shows the original production build on the left and the refinement on the right.

## Before and after

| Viewport | All eight decks | Preview dialog | Opening frame of the reel |
| --- | --- | --- | --- |
| Desktop · 1440 × 900 | [Light](compare-light-1440.png) · [Dark](compare-dark-1440.png) | [Light](compare-light-1440-preview.png) · [Dark](compare-dark-1440-preview.png) | [Light](compare-light-1440-intro.png) · [Dark](compare-dark-1440-intro.png) |
| Tablet · 768 × 1024 | [Light](compare-light-768.png) · [Dark](compare-dark-768.png) | [Light](compare-light-768-preview.png) · [Dark](compare-dark-768-preview.png) | |
| Phone · 390 × 844 | [Light](compare-light-390.png) · [Dark](compare-dark-390.png) | [Light](compare-light-390-preview.png) · [Dark](compare-dark-390-preview.png) | [Light](compare-light-390-intro.png) · [Dark](compare-dark-390-intro.png) |
| Landscape phone · 568 × 320 | | [Light](compare-light-568-preview.png) · [Dark](compare-dark-568-preview.png) | |

The full gallery captures use the static layout available with reduced motion or **Browse all decks**. The reel captures use normal motion. The screenshots are from local Chromium, with touch emulation for phones and tablets.

### Interaction details

- **Reel:** the first decks are visible on entry. The animated slides and the interactive grid now share a sticky origin. The previous crossfade drew the same slide at two heights. [Desktop mid-scroll](after-light-1440-ribbon.png) · [Desktop settled](after-light-1440-landed.png) · [Phone settled](after-dark-390-landed.png).
- **Cards:** the pointer effect no longer leaves squares over the text or charts at rest. Opening arrows sit beside the captions. [Hover before](before-light-1440-hover.png) · [After](after-light-1440-hover.png) · [Dark](after-dark-1440-hover.png).
- **Preview:** choose Preview or Outline, press the left/right arrows, or swipe across the slide. Escape and the close button return focus to the opening card. At 320 px, switching slides previously changed the height by about 25 px on seven decks. Both descriptions now share the same space. At 568 × 320, the controls used to sit below the visible area; they now fit alongside the slide.
- **Typography and color:** the heading uses the workflow's Bricolage Grotesque treatment. Supporting text and controls use Geist, with Geist Mono for numbers. The 16:9 slides retain Georgia and Arial and use their own eight palettes across both appearances.

## Checks

- Production build and TypeScript passed. [23/23 homepage tests](tests.txt) passed, including normal motion, reduced motion, WebGL fallback, keyboard return and phone rotation. The landing JS and CSS chunks grew by 373 bytes combined after gzip. The reel renderer is still deferred. No packages were added.
- [50 layout checks and 106 preview checks](layout.json) at 25 viewport sizes, 320–1920 px wide, in light and dark modes. No horizontal overflow, cut-off slide text, overlapping cards or shifted switchers. All opening cards regained focus. This included 32 touch checks swiping in both directions. Eight local Taste inspections found no gallery issues.
- [Six motion checks](motion.json), including short desktop and landscape tablet: zero pixels of vertical separation between the canvas and grid at the crossfade. Forward/reverse scrolling, keyboard entry and the direct gallery link worked. A wheel gesture in the open dialog did not scroll the page behind it.
- **Accessibility:** 66 scoped axe scans reported no violations. In each scan axe could not identify backgrounds behind the SVG text. [Separate contrast calculations](contrast.json) used the slide colors and opacity values. The lowest measured slide text contrast was 4.91:1, and the lowest bar contrast was 3.10:1. Screen-reader output was inspected through the browser accessibility tree. Physical devices, assistive technology, Safari and Firefox were not tested.
- [12 comparisons with the saved build](regression.json): no changed pixels from the navbar through the end of Features, including the hero, supported files and workflow poster. Text, internal geometry, fonts, colors and links below the gallery also matched. The homepage suite exercises the approved workflow video.

## Review references

The local dashboard's theme strip informed the unobstructed artwork and caption arrows. The existing workflow and Features sections informed type and spacing. [21st.dev Gallery Grid with Lightbox](https://21st.dev/@moumensoliman/components/gallery-grid-block-shadcnui) and [Hairline Expanding Gallery](https://hairlineui.com/ui/expanding-gallery) informed the keyboard and touch checks. [Astryx Dialog](https://astryx.atmeta.com/components/Dialog) and its token documentation informed the dialog sizing and focus review. The existing native dialog handles focus and dismissal.

Hallmark's final render check had zero failures. Its advisories covered disabled styling (these controls have no disabled state), button height (the full slide is the target), and page-wide type and control sizes in the approved sections. The 21st.dev check used a generic markup sample; application source and captures stayed local.
