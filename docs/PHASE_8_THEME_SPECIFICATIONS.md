# Phase 8, Stage B — Premium theme specifications

**Recommendation: 11 distinct systems.** The names, palette values, point sizes, grids and capacities below are **proposed SlideForge targets**, not measurements of source templates. References and what was actually observed are in the [research report](PHASE_8_DESIGN_RESEARCH.md). The [comparison sheets](../artifacts/phase-8-stage-b/README.md) are original static studies. No theme is implemented.

## Common typesetting and geometry

- Work on SlideForge's existing 10 × 5.625 in 16:9 canvas; dimensions here are in inches on that canvas and type sizes are PowerPoint points. Theme tokens should resolve to explicit units, then convert consistently to browser and PPTX coordinates. Below, margins are **left/right, top, bottom**; gap is the column gutter. A named grid can reserve a separate citation rail. Align text optically inside grid slots; keep data and citation edges aligned across slides of the same family.
- Type sizes in theme cards are **cover / divider / content title / body / labels / source footer**. Choose the upper display size only when geometry and the text fit. Prefer two headline lines, 1.12–1.26 body line height where fonts permit, and approximately 35–60 characters per reading line. Small metadata never carries the main claim. Normal body minimum **14 pt**, evidence labels normally **≥11 pt**, appendix body **≥12 pt**, source footer **≥9 pt**; move detail to a continuation, notes or appendix rather than shrinking below the budget. If a venue needs larger data/footnotes, use the lower density variant. Word limits below are targets for visible narrative copy, excluding supported data labels/footers; measured fit wins for long words, CJK and other scripts.
- Aim at least **4.5:1 for normal text**, **3:1 for large text** (18 pt regular or 14 pt bold) and **3:1 for necessary graphical distinctions** as practical contrast targets; verify plot marks over their actual background, not just swatches. Never depend on color alone for series, gain/loss, selection, stage or confidence. In photo variants use a measured quiet crop, an opaque or tested scrim zone, or put copy on a solid side. Resolve reading order independently of z-order.
- The proposed base ink/background pairs were calculated at **13.26:1 to 16.73:1**, except Swiss Grid at **17.46:1**. These are solid token measurements, not slide-level results. Studio Pop's violet field `#CAA0F4` against its paper `#F9F2DE` is only **1.91:1**; use it as a decorative/support field with dark ink, never as normal text or the sole mark for evidence.
- Every source-bearing slide keeps a readable source cue (file and locator, abbreviated or numbered with traceable detail). Keep all original references in the plan/editor, and make full references discoverable offline in notes or a references appendix when compact footers omit them. Media credits are distinct from evidence citations. Prioritize scope/period/unit labels and preserve negative signs, uncertainty and qualifiers.
- Registered type pairs below use **SIL OFL 1.1** families; see license links below. Typography is fictional reference-independent styling. Stage C should test static font cuts, line breaking, coverage and font fallback in Windows/Mac Office and Chromium; font installation and embedding are separate decisions. A recipient missing an open font may see Office substitute differently than CSS. Select and pin an Office-safe export face when reliable rendering with a required open face cannot be shown, and run both outputs with that face. There is no current turnkey font-embedding path in SlideForge/PptxGenJS. Office fallbacks are assumed available only on tested configurations and are not to be redistributed.

| Preferred family | License | Proposed fallback |
| --- | --- | --- |
| [Manrope](https://github.com/google/fonts/blob/main/ofl/manrope/OFL.txt) | OFL 1.1 | Arial |
| [Inter](https://github.com/google/fonts/blob/main/ofl/inter/OFL.txt) | OFL 1.1 | Arial |
| [Source Serif 4](https://github.com/google/fonts/blob/main/ofl/sourceserif4/OFL.txt) | OFL 1.1 | Georgia, then Times New Roman |
| [IBM Plex Sans](https://github.com/google/fonts/blob/main/ofl/ibmplexsans/OFL.txt), [IBM Plex Mono](https://github.com/google/fonts/blob/main/ofl/ibmplexmono/OFL.txt) | OFL 1.1 | Arial; Consolas, then Courier New |
| [Space Grotesk](https://github.com/google/fonts/blob/main/ofl/spacegrotesk/OFL.txt) | OFL 1.1 | Arial; Arial Bold for display weight |
| [Bodoni Moda](https://github.com/google/fonts/blob/main/ofl/bodonimoda/OFL.txt) | OFL 1.1 | Georgia with alternate line break; never use a thin Didone for body copy |
| [Noto Sans](https://github.com/google/fonts/blob/main/ofl/notosans/OFL.txt) | OFL 1.1 | Arial for supported Latin; select licensed, script-specific fallbacks and re-measure where required (e.g. [Noto CJK](https://github.com/notofonts/noto-cjk/blob/main/LICENSE)). |

## Theme differentiation matrix

| Theme | Layout, whitespace and density | Type and color use | Image and decorative geometry | Cover → divider → close | Chart → table |
| --- | --- | --- | --- | --- | --- |
| **Boardroom** · Executive | Decision register and 4/8 evidence split; moderate | Manrope neutral; blue for decision/status | Rare documentary strip; straight rails | Docket front → numbered decision chapter → approval register | Neutral benchmark bars → ruled period/budget table |
| **Obsidian Systems** · Modern Technology | Inset modular schematic with right spec rail; medium | Space Grotesk + IBM Plex Mono metadata; graphite with mint | Contained UI and schematic nodes; no ambient glow | Diagram field → system boundary → architecture recap | Telemetry traces → capability matrix |
| **Venture** · Startup Pitch | Alternating big thesis and compact proof; low | Bold Manrope; cobalt and lime on separate fields | Cropped product, typed team strip; oversized benchmark | One-sentence thesis/metric → problem pivot → funding ask | Traction line → evidence/unit economics table |
| **Dispatch** · Editorial | Uneven 5/7 article spreads and inset captions; medium | Source Serif with a sans subordinate; paper and rust | Photojournalistic crops; folio and hairline | Masthead spread → chapter lead → last word | Grayscale plot with rust annotation → inset figure table |
| **Data Intelligence** | Full plots and aligned small multiples; high evidence density | IBM Plex Sans/Mono; teal positive emphasis and ink negative cue | Almost no photography; baseline, reference band | Claim and KPI strip → series marker → forecast/risks register | Direct-labeled native chart → native ledger/totals |
| **Studio Pop** · Creative Studio | Offset collage, specimen boards and one loud moment; low-medium | Heavy Space Grotesk; violet, acidic yellow and coral accents | Product/mockup tiles; one editable stamp or scallop | Poster → specimen chapter → portfolio/contact plate | Bold simple bars → quiet neutral specs table |
| **Research Folio** · Academic | Figure-first grid, methods/limitations rail; medium-high | Source Serif + Noto Sans; blue and warm white | Captioned evidence images; figure tags/brackets | Study question → methodological divider → findings with limits | Small multiples/scatter → variable/CI ledger |
| **Cinematic** | Three-act scale changes; full-width frames; very low | Space Grotesk in black/ivory; amber tied to lighting | One hero scene or object, minimal decoration | Wide reveal → intertitle → final image/CTA | Quiet proof slide → separate light spec sheet |
| **Swiss Grid** · Swiss Minimal | Strict 12×6 modular grid with asymmetric empty spans; medium | Inter; ink and one red signal | Monochrome crop; typographic index and sparse lines | Grid/poster → huge ordinal → aligned proposition | Flat bars and dot plots → typographic rule-based table |
| **Atelier** · Luxury | Object plate and specimen details with deliberate negative space; low | Bodoni Moda + Inter; porcelain, espresso and bronze | Consistent studio crops; material swatch, no sticker collage | Portrait/object plate → collection detail → invitation | Tonal ranked bars → sparse catalog ledger |
| **Campaign Signal** · Marketing | Recurring headline + proof/change sequence; lanes for execution; medium | Manrope + IBM Plex Sans; dark plum, peach and blue | Ad creative triptychs; restrained channels/ribbons | Campaign promise → message phase → next test | Channel compare/step bars → experiment and spend ledger |

**Discrimination rule:** the layouts must remain recognizable when swatches are desaturated; use the same synthetic brief to compare covers, data, chapter breaks and closing slides. The genre budgets are defaults, not requirements to fill: metadata is optional, and an absent hero image triggers a deliberate no-image composition.

## Proposed theme specifications

### Boardroom — Executive

- **Identity/purpose:** board decisions, corporate reporting and strategic updates. `#F5F4F0` paper, `#162334` ink, `#385B90` decision blue, `#536172` secondary; white evidence pages and an occasional blue chapter field. Fonts Manrope/Inter, both → Arial. Type **40/34/26/16/12/10**. Spacing **0.10/0.20/0.40/0.60**; **12 cols**, margins **0.62/0.48/0.42**, gap **0.18**. Align folio, question and disposition with major grid edges.
- **Composition:** cover puts quarter and decision title on left, mandate/date in a narrow right docket. Divider pairs an ordinal and decision question. Agenda is an indexed decision queue; summary is recommendation + 2–3 evidence rows. Body defaults to a 4/8 commentary/evidence split or 6/6 options with matched criteria. Process is an approval line, with a shaped checkpoint for each decision. One cropped documentary image only if it supports the decision. Close with decision, owner and timing; full motion brief in notes.
- **Data and limits:** native neutral 0-baseline bars with one highlighted comparison; compact native table, right-aligned values and a heavier totals line; no chart on image fields. Citation on bottom-left paired with slide index. Target **≤85 words**, **3 evidence items**, **6 rows × 5 fields** before continuation. Evidence labels carry period and unit.

### Obsidian Systems — Modern Technology

- **Identity/purpose:** technical product, architecture, ecosystem and implementation brief. `#101522` graphite, `#EEF4FA` ink, `#7DE3C7` system mint, `#AAB6CD` secondary, `#26354B` boundaries; light neutral fallback for complex evidence. Space Grotesk/IBM Plex Sans, both → Arial; IBM Plex Mono labels → Consolas. Type **44/36/27/16/12/10**. Spacing **0.09/0.18/0.36/0.54**; **12 cols**, margins **0.50/0.42/0.42**, gap **0.16**.
- **Composition:** cover uses an inset system field on the right and a short technical claim on left. Dividers introduce the next layer using one boundary/pin. Feature variants include annotated UI, capability-vs-enabler grid, and a left-to-right flow with explicitly connected nodes; use a narrow spec rail rather than shadowed cards. Keep screenshots legible with `contain` and crop an actual UI region only when annotations refer to it. Close as one annotated architecture overview with the next gate.
- **Data and limits:** native parity-tested line/telemetry chart with instrument-style axis labels; specs in a native capability matrix with headers and plain-text status codes. Footer is a one-line field note. **≤70 words**, **≤6 nodes / 7 edges**, technical captions ≥12 pt; queue excess relationships in a follow-up. No CSS glow or translucent glass required.

### Venture — Startup Pitch

- **Identity/purpose:** pitch, product introduction, fundraising and sales narrative. `#F6F9FF` backdrop, `#17214B` ink, `#2446C2` cobalt, `#DDF785` highlight, `#51617C` supporting; one light or cobalt field per scene. Manrope/Inter → Arial. Type **49/40/30/17/12/10**. Spacing **0.12/0.24/0.48/0.72**; **10 cols**, margins **0.48/0.42/0.42**, gap **0.20**, assert equal metric baselines.
- **Composition:** thesis + one evidence point, with a large anchored crop only if material exists. Divider is an oversized premise/pivot with a narrow position marker. Problem/solution uses asymmetric text and image; traction alternates one featured KPI, short proof and product sequence. Team supports up to four labeled portraits, no fabricated profiles. Numbered funding asks/deliverables finish the story. No repeated panel dashboard.
- **Data and limits:** one native line/column traction plot per narrative beat; market sizes in ordered labeled quantities with comparable denominators, no decorative area encoding. Compact milestone or unit-economics table in support/appendix. Bottom proof cue, time window and cohort after label. **≤55 words**, **1 lead KPI + 2 supporting**, **four** portraits or steps.

### Dispatch — Editorial

- **Identity/purpose:** thought leadership, feature narrative, policy story or case study. `#F9F5EB` paper, `#242220` ink, `#943C29` rust, `#5E5B56` secondary; white reading page, occasional tinted section spread. Source Serif 4 → Georgia; Inter → Arial. Type **48/38/29/16/11/10**. Spacing **0.11/0.22/0.44/0.66**; **12 cols** with **5/7 or 7/5** and reserved folio, margins **0.55/0.50/0.41**, gap **0.18**.
- **Composition:** masthead + lead image and standfirst; alternating wide/right images with narrow text or inset quotation, no decorative script on evidence. Divider is a chapter lead/folio, not a color rail. Body uses sidebar evidence, captioned figure, stand-alone pull quote and case story running across two slides. Image edge aligned with caption and folio. Close with a short editorial takeaway and one further question.
- **Data and limits:** monochrome native columns/lines plus rust editorial focus and restrained rules; small native evidence table or figure inset, no colored card grids. Inline source marker and bottom folio, credit next to photo. **≤85 words** across at most **two** reading columns; a pull quote is **≤32 words** with verified attribution.

### Data Intelligence

- **Identity/purpose:** quantitative readouts and finance analysis. `#F4F8F7` surface, `#102A31` ink, `#007969` teal, `#A03E35` signed-negative, `#4F6667` secondary. White plot fields; tinted baseline zones only when meaningful. IBM Plex Sans → Arial, IBM Plex Mono → Consolas for numeric labels and audit IDs. Type **39/34/26/15/11/10**. Spacing **0.08/0.16/0.32/0.56**; **12 cols**, rows align around plot/baseline, margins **0.48/0.39/0.45**, gap **0.18**.
- **Composition:** cover opens with an observed claim and a compact KPI strip. Divider uses data-family name and measure window. Default variants are full-width plot with annotation, two synchronized plots, or 3/9 interpretation-to-evidence. KPI with typed value, unit, label and comparison baseline; chart is the largest region. Photos seldom appear; neutral ruled separators and baselines are the decoration. Close with detected drivers and a forecast/risk register.
- **Data and limits:** prefer native bar, line, scatter and component tables. Combinations only with defined series/axis contracts; default to matched small multiples for unlike units. Reconciliation ledger needs totals, signs, explicit missing values and table notes. Bottom caption carries units, exact period and source. **≤65 narrative words**, **≤2 plots per slide** at equal axis scales for same-unit comparisons, **8 rows × 6 fields** on evidence view, same size/word floors as above.

### Studio Pop — Creative Studio

- **Identity/purpose:** creative proposals, portfolios, brand explorations. `#F9F2DE` base, `#141026` ink, `#CAA0F4` violet, `#D9F46A` acid, `#FF805C` coral. One bold field or stamp per focal region. Space Grotesk heavy → Arial Bold; Inter → Arial. Type **54/44/31/16/12/10**. Spacing **0.12/0.24/0.48/0.72**; **8 cols**, margins **0.48/0.44/0.42**, gap **0.22**; collage edges still follow grid.
- **Composition:** cover is a typographic poster and one offset specimen. Divider becomes a typographic/color specimen, not a set of cards. Case study shows before/after with two comparable crops or an annotated 1+2 image triptych. Creative assets may overlap only inside their field; labels always on solid. Diagrams use bold connectors and one small native stamp, no imported logo/sticker marks. Close as one deliberately quiet contact/decision plate.
- **Data and limits:** simple native rank bars with a restrained neutral plot guide, plain native table with labeled swatches outside grid. Footer on a neutral inset when collage bleeds. **≤65 words**, **≤3 media regions**, one stamp, body never flows over the display word or numerical label.

### Research Folio — Academic

- **Identity/purpose:** research, education, methodology and results. `#FFFDF7` ivory, `#222C34` ink, `#2D5B80` science blue, `#526575` secondary, `#E8EFF4` panel. Use clear light readings with occasional dark or blue statement-only breaks. Source Serif 4 → Georgia, Noto Sans → Arial/script fallback. Type **42/34/27/16/12/10**. Spacing **0.10/0.20/0.40/0.60**; **12 cols**, split **8/4**, margins **0.55/0.44/0.46**, gap **0.20**.
- **Composition:** cover names study, question, cohort and time; divider isolates question or method. Variants: claim–method, figure + numbered caption, two comparable cohorts, limitations rail, ordered stage diagram; textbook text and photographic evidence separated. Keep original axes and crop only non-evidential margins of supplied figures. Conclusion: findings, uncertainty, next study. Separate references from speaker prose.
- **Data and limits:** plot same scales for matched groups; bars/lines/scatter carry labels, units and confidence definitions. Unsupported error bars use clearly labeled editable overlays only after alignment tests or a confidence-interval table. Tables show n, units and uncertainty. Footnote carries study citation plus figure ID; full references in appendix. **≤95 words**, **≤2 plots**, **8 rows × 5 fields**.

### Cinematic

- **Identity/purpose:** launches, keynotes, visual narratives, dramatic product reveals. `#10100F` black, `#F9EFE0` warm white, `#E9A15F` amber, `#B8ADA0` secondary; use a solid dark intertitle between photos, and light technical pages where useful. Space Grotesk → Arial; Manrope → Arial. Type **56/46/30/18/12/10**. Spacing **0.14/0.28/0.56/0.84**; **6 stage columns**, margins **0.52/0.46/0.43**, gap **0.24**; original subject sets focal zone.
- **Composition:** full-width scene with a managed headline zone; optional bare intertitle as the no-image cover. Divider is a centered short act title or crop diagonal cut; do not import film marks. Content variants alternate wide hero, one product detail and pause; photo crop may bleed, caption stays on an intentional solid band when needed. Close returns to the motif with one call to action.
- **Data and limits:** one oversized unit-aware number or native one-series proof plot on quiet solid surface; move a detailed native spec table to a light appendix. Only one photographic focal subject; no text on unmeasured imagery. **≤30 words**, **one dominant proof point**; no badge stack or glow needed.

### Swiss Grid — Swiss Minimal

- **Identity/purpose:** structured briefings and technical/editorial instruction. `#FAFAF7` paper, `#151515` ink, `#C52223` single accent, `#545454` secondary, `#DDDCD8` non-semantic rules. Inter Bold/regular → Arial, IBM Plex Mono index → Consolas. Type **49/42/28/16/11/10**; standalone ordinal may use **72–86** when space permits. Spacing **0.10/0.20/0.40/0.60**; **12 cols × 6 modular bands**, margins **0.48/0.44/0.42**, gap **0.14**; lock left title, number and folio anchors.
- **Composition:** cover anchors to one edge with visible grid only in a bounded corner. Divider breaks the reading rhythm with asymmetric ordinal field. Use open 3/6/3 or two-column reading, labeled matrix, dates rail, stepped process, one monochrome architectural crop. Accent one signal only. Close: aligned proposition and small numbered next step, no “thanks” boilerplate required.
- **Data and limits:** flat single-focus native bars, dot/column comparison with sharp axes; row rules rather than bands for tables. Footer anchored to base grid. **≤75 words**, **4 comparison cells**, or **6 milestones**. Lines ≤1 pt decorative except a deliberately thick index rule; blank modules allowed.

### Atelier — Luxury

- **Identity/purpose:** crafted product, premium showroom, materials and hospitality. `#F5EEE4` porcelain, `#2E231E` espresso, `#785337` bronze, `#5F544D` secondary; occasional charcoal spread, single warm photo grade. Bodoni Moda medium → Georgia; Inter → Arial. Type **52/43/31/16/11/10**. Spacing **0.13/0.26/0.52/0.78**; **8 cols**, margins **0.69/0.53/0.43**, gap **0.21**; prefer vertical specimen axes and off-center subject.
- **Composition:** portrait/object plate in a generous mat; title can straddle separate regions only with a safe, opaque type field. Divider is a material detail plus one line. Alternate narrow product margin/narrative and diptych detail with short captions. A native hairline, swatch or inventory tag is enough. Close as an invitation with collection detail and next action. Large serif should never rely on thin hairlines to be legible.
- **Data and limits:** short neutral/bronze native rank chart and catalog ledger with aligned figures; evidence on clean porcelain, not on photos. Footer/caption paired as asset credit and proof cue. **≤52 words**, up to **2 images** and **5 × 4** table; expand catalog across pages.

### Campaign Signal — Marketing

- **Identity/purpose:** campaigns, launch plans and readouts. `#FFFAF5` light base, `#241C35` plum, `#B94537` action coral, `#3556AA` channel blue, `#F5D5BF` peach field, `#65596E` secondary. Manrope/IBM Plex Sans → Arial. Type **46/36/28/16/12/10**. Spacing **0.11/0.22/0.44/0.66**; **12 cols**, **3-lane** options, margins **0.53/0.44/0.44**, gap **0.18**. Keep row anchors fixed between brief and retrospective.
- **Composition:** one campaign promise and creative hero; message, channel and outcome dividers alternate with quieter proof. Use mockup triptych, message/creative before–after, experiment readout and channel-lane roadmap. Show CTA and ownership separately from claims. No web navbar imitation. Close with next experiment, decision date and target so it serves the actual team.
- **Data and limits:** native sorted bars with one highlighted channel; stages represented as labeled bars with explicit same-cohort conversions rather than unconstrained area. Spend/outcome table should align units and distinguish targets from actuals; add assumptions and period in footer. **≤78 words**, **≤3 lanes or creatives**, **up to 6 rows × 5 fields**. Tell one campaign outcome per chart.

## Coverage contract for all 15 semantic types

Standard variants must work for **every** theme with its own slots, geometry and style values. The [layout catalog](PHASE_8_DESIGN_RESEARCH.md#layout-variant-catalog) defines payloads and fallbacks. Themes may select different preferred variants, but none can silently drop a type: fall back to a valid in-theme variant with visible diagnostics when content/assets are missing.

| Type | Required variant options for first collection |
| --- | --- |
| `title` | Typographic poster, docket, editorial spread, full-bleed or inset portrait, evidence opener. |
| `agenda` | Numbered list/index, paired rows, three chapter headings; omit redundant narrative when explicit. |
| `section` | Oversized ordinal, image/intertitle, milestone marker, plain question. |
| `executive-summary` | Decision register; claim + supporting evidence; ranked facts + caveat. |
| `text` | Narrow statement, two-column prose, annotated image/figure where available, layered case story. |
| `comparison` | Paired regions, before/after, evidence matrix; use like units and comparable crop. |
| `metric` | Hero, small multiples, target/current strip; numbers must use structured provenance where available. |
| `chart` | Full-width plot, plot + reading rail, two matched plots; data-aware native fallback. |
| `table` | Editorial inline table, native ledger, continuation/appendix. |
| `timeline` | Indexed rail, multi-lane roadmap, sequential list fallback. |
| `process` | Numbered steps, linear connectors, bounded graph when relationships are available. |
| `quote` | Short typographic statement, two-region testimonial, image optional with attribution. |
| `image` | Bleed, split, framed/product/captioned diptych, no-asset text fallback. |
| `conclusion` | Decision/owner/date, single call-to-action, closing statement, forecast/limits. |
| `appendix` | Method/source register, continued native table or contrast-safe evidence grid. |
