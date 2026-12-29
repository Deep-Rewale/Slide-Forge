# Phase 8 Stage D.1 — Premium visual refinement

[Editable decks and comparisons](../artifacts/phase-8-stage-d-refinement/README.md) · [Color](../artifacts/phase-8-stage-d-refinement/sheets/system-color.png) · [Grayscale](../artifacts/phase-8-stage-d-refinement/sheets/system-grayscale.png)

Eleven new opt-in package versions and their editable review decks are ready for visual review. Stage E awaits that review.

## Reference review and specific changes

Reopened all ten supplied images (U1–U10), all thirteen publisher references using the current public surfaces and the stored Stage B publisher captures, and all 44 original studies. Read the [approved specifications](PHASE_8_THEME_SPECIFICATIONS.md) beside the [reference manifest](PHASE_8_DESIGN_RESEARCH.md#reference-manifest), the Stage D [editable decks and Office renders](../artifacts/phase-8-stage-d/README.md), the color/grayscale sheets and all three paired renderer sheets. The strongest differences were scale and image positioning, not palette. Several Stage D covers used a small headline on a large paper field, three serif systems were visually close, scene timing was often a title followed by a subtitle and line, and dark telemetry and cinematic proof could read as generic dark versions of the same chart.

| Theme / refined pin | Reference signal and refinement from Stage D |
| --- | --- |
| Boardroom `v2` | The Block deck separates a decision from the supporting numbers; U6’s alternate axes make whitespace purposeful. A deep-ink docket has large Manrope, a monospaced folio and a separate mandate shelf. The evidence moves to a dark proof rail; the close is now a two-part decision register. |
| Swiss Grid `v2` | U2 and the Swiss Grid gallery use actual alignment across the page, very large indices and one deliberate signal. The new cover, divider, narrative, chart and close anchor to the 12×6 grid. Inter and Plex Mono divide proposition from index; a baseline rule replaces the old decorative corner grid. |
| Data Intelligence `v3` | The Financial Outlook and U6 separate observed claims, numerical measures and reconciliation. The strong, monospaced KPI is in an audit band; the plot and wider ledger have aligned headings; the close has an outlook and a distinct follow-up register. No unverified forecast or combined-unit plotting. |
| Cinematic `v3` | U3 frames a wide headline with a staged low subject; Pitch Launch alternates scale and returns to its opening language. A wide protected display field leaves more vertical room for the subject, the close uses a tall edge crop, and a quiet centered intertitle deliberately takes the no-image case. |
| Venture `v2` | U8 separates thesis, proof and a stated ask; Spacework alternates tight assertions with product proof. Large Manrope on navy and an inset lime proof form replace the paper opener. A new ask field supports a typed target; the genre sample states its fictional seed raise explicitly. |
| Dispatch `v2` | The Slidesgo editorial reference and U7 alternate photo proportions, captions and reading columns. Source Serif 4 distinguishes masthead and standfirst. The image is a wide lower cover crop, near-full-height on the chapter and opposite on the editorial plate. The centered last word is a tonal pause. |
| Research Folio `v2` | The IPCC and U4 vary question, method and figure roles more than the old one-tone folio. The study opens beside an exhibit; the dark method spread changes tempo; the findings chart and caption rail are distinct from the limitations and follow-up panel. |
| Obsidian Systems `v2` | Block Engineering, U9 and U10 make technical boundaries earn their space. The empty Stage D panel becomes an indexed hexagonal enclosure; bounded reading lanes, mono labels, right-hand telemetry and a release-gate plate distinguish the system. The generic theme invents no node relationships. |
| Studio Pop `v2` | U5 and the two portfolio references sustain a graphic motif across different weights and crops. An ellipse, a single diamond and a scalloped interlude replace nested rectangles. The loud poster and rotated rhythm of image positions contrast with a small, legible proof composition. |
| Atelier `v2` | U1, U7 and the Tosea plates use editorial serif, material studies and tonal contrast. Bodoni Moda’s optical display cut, right-set title, longer portrait and edge detail are distinct from Dispatch. A dark, reversed collection invitation replaces the repeated cover silhouette. |
| Campaign Signal `v2` | Pitch’s campaign establishes a different frame for creative, outcome and action; the SlidesCarnival report supports quieter evidence. A large left creative exhibit, triangular signal, dark chapter with a vertical phase panel and a right-hand action field replace repeated header and footer strips. |

The side-by-side progression uses the permitted Stage B studies rather than reproducing publisher images. The repair content stays common across themes; a few approved typed measures or illustrations are shown only where the layout now has a place for them. The separate genre examples use synthetic data, original illustrations and the same renderer and editable data fields as other presentations.

## Typography, compatibility and evidence

- Browser and Office use the same static Manrope, Inter, Source Serif 4, Space Grotesk, IBM Plex Sans, IBM Plex Mono, Bodoni Moda and Noto Sans cuts at the roles listed in the typography sheet. Large display and tight display leading are independent of readable body and citation defaults. The resolver uses conservative, version-scoped advance measurements for ASCII and its prior script-aware estimates for other characters. The web cuts are local WOFF2; the desktop TTF bundle includes each SIL OFL 1.1 license. **The PPTX files do not embed fonts.** `fontProfile: 'portable'` explicitly pins the Arial/Georgia/Consolas alternatives and refits the text. Existing Japanese, CJK, Korean, RTL and Devanagari policy still selects script-aware faces.
- Office initially substituted Calibri for the optical serif instances. The TTF legacy family name is `Source Serif 4 28pt` or `Bodoni Moda 48pt`; the refined packages reference those exact names. The [rendered-face manifest](../artifacts/phase-8-stage-d-refinement/office-font-faces.json) reads the actual glyph faces from PowerPoint PDFs, separately from the browser’s loaded local fonts and the OOXML font requests.
- Layout IDs retain their semantic names, with `@2` preferences and `@2` same-theme fallbacks. Theme pins advance by one under `stage-d.1`; no migration or automatic application runs. All 15 semantic types and fallback families remain. A theme/layout cross-version mismatch is rejected. Historical scenes use their old typography/geometry, existing snapshotted pins and overrides, and the existing write gate. Optional portable pins are included in the existing export identity. Stable `sf:` object names stay tied to the slide and logical slot.
- Browser and PowerPoint share the same compiled boxes, type settings and source evidence. The native editable marks add triangle, diamond and hexagon to the existing rect/ellipse/line set. Sourced charts, tables and workbook values stay literal. Some native Office chart scaling details, text baselines and antialiasing differ from Chromium; compare the full-size canvases rather than thumbnails.
- The existing source, quality and export contracts remain: all 33 Quality rules, cited data and embedded workbooks, bounded drawings, deliberate overlap, unchanged request/checkpoint/PPTX limits. Missing pictures and mixed scales are resolved within the theme. One illustration per slide remains the asset model; the genre drawings are a small bundled fixture set, not a private asset library.

## Verification

The [review index](../artifacts/phase-8-stage-d-refinement/README.md) links 11 refined common decks, 11 synthetic genre decks, three portable proofs, and a four-slide fallback proof with matched full-size renders. The Office pass exercises slideshows and verifies shape/text/cell/picture and chart-workbook edits after reopening disposable copies of all 25 full decks. Native IDs and package relationships are also checked on every API download. Open the PowerPoint files themselves to assess typography, image pacing and hierarchy.

| Verification | Result |
| --- | --- |
| Phase 7, Phase 6 | 111/111 and 16/16 |
| Server smoke and legacy PowerPoint structure | 422/422 and 144/144 |
| Stage C | 8/8 server and 1/1 authenticated browser |
| Stage D and D.1 | 18/18 server: 15 Stage D and 3 refinement tests; original Stage D browser plus all four refinement capture profiles passed |
| Editor / Quality, history, homepage | 16/16, 2/2 and 17/17 |
| Live Stage H and I | 1/1 each against the local backend and production preview |
| Production build and `git diff --check` | Passed |

[Resource results](../artifacts/phase-8-stage-d-refinement/measurements.json) use the same worker and limits as Stage D while using the genre slides as inputs. Timings are local samples, not a controlled comparison against the previous brief. The mixed 60-slide deck resolved in **14.7 ms** median warm time and rendered plus validated in **757 ms**; the request was **41.0 KiB**, the checkpoint **41.4 KiB**, the PPTX **3.00 MiB**, and peak process RSS **199.6 MiB**. The 24-slide image-heavy deck was the largest at **7.35 MiB**. All five samples stayed under the **1 MiB request / 512 KiB checkpoint / 40 MiB PPTX** caps.

Existing Quality browser failures from Stage D were investigated at their exact checkpoints: the two timeouts waited for polling-driven status changes; the refinement failure showed the mocked persisted title still at the applied value after the preview had already undone it. These were on legacy fixture plans. The unchanged Quality suite passed all 16 cases both in its normal invocation and in a serial run during D.1. The earlier intermittent failures were not reproduced.

### Limits of the review

The native font and slideshow review covers one installed Windows Office build. Another machine can substitute fonts if the bundle is absent; use the explicit portable edition where needed. The genre art uses original illustrations, not the reference photography, and some shared secondary compositions remain intentionally quiet. The sheets show the design differences and leave the visual-approval decision to the reviewer.
