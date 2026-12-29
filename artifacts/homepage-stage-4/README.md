# Stage 4 · Features & Capabilities

[Open Features locally](http://localhost:5173/#features) · [UIAble vs SlideForge](reference-vs-stage4-1440.png) · [Before and after](before-after-1440.png) · [Light and dark](themes-1440.png) · [Sample PowerPoint](alpine-summer.pptx)

**Ready for visual approval.** UIAble’s Portfolio Showcase Grid replaces the rotating Sources, Planning, Editing and Review section. All four panels are visible in reading order. **View examples** goes to `#examples`. The existing [source-verification link](http://localhost:5173/#source-verification) and [legacy review link](http://localhost:5173/#story-refine) land on “Present with confidence.” **Verify a claim** opens the example with a source fact, AI summary and AI recommendation together.

## Browser screenshots

These captures use the public UIAble demo and local production builds from before and after Stage 4. The comparison files place the original captures together with labels. The public demo supplies a light reference.

| View | UIAble vs SlideForge | Before vs after | Both appearances | In context |
| --- | --- | --- | --- | --- |
| Desktop · 1440 | [Compare](reference-vs-stage4-1440.png) | [Compare](before-after-1440.png) | [Compare](themes-1440.png) | [Workflow → Features → Examples](context-1440.png) |
| Tablet · 768 | [Compare](reference-vs-stage4-768.png) | [Compare](before-after-768.png) | [Compare](themes-768.png) | [Light viewport](viewport-light-768.png) · [Dark viewport](viewport-dark-768.png) |
| Phone · 390 | [Compare](reference-vs-stage4-390.png) | [Compare](before-after-390.png) | [Compare](themes-390.png) | [Workflow → Features → Examples](context-390.png) |

| Viewport | Original | Before | Stage 4 |
| --- | --- | --- | --- |
| 1440 × 900 | [UIAble](uiable-1440.png) | [Light](before-light-1440.png) · [Dark](before-dark-1440.png) | [Light](after-light-1440.png) · [Dark](after-dark-1440.png) |
| 1280 × 800 | [UIAble](uiable-1280.png) | [Light](before-light-1280.png) · [Dark](before-dark-1280.png) | [Light](after-light-1280.png) · [Dark](after-dark-1280.png) |
| 1024 × 840 | [UIAble](uiable-1024.png) | [Light](before-light-1024.png) · [Dark](before-dark-1024.png) | [Light](after-light-1024.png) · [Dark](after-dark-1024.png) |
| 768 × 1024 | [UIAble](uiable-768.png) | [Light](before-light-768.png) · [Dark](before-dark-768.png) | [Light](after-light-768.png) · [Dark](after-dark-768.png) |
| 390 × 844 | [UIAble](uiable-390.png) | [Light](before-light-390.png) · [Dark](before-dark-390.png) | [Light](after-light-390.png) · [Dark](after-dark-390.png) |
| 320 × 780 | [UIAble](uiable-320.png) | [Light](before-light-320.png) · [Dark](before-dark-320.png) | [Light](after-light-320.png) · [Dark](after-dark-320.png) |

Anchored first view with the floating navigation: [desktop light](viewport-light-1440.png) · [desktop dark](viewport-dark-1440.png) · [phone light](viewport-light-390.png) · [phone dark](viewport-dark-390.png).

### Reference fidelity

- The 12-column grid uses 7:5 above 5:7. At 1440 px, the first row starts at x=112, y=332 within the section. The panels measure **696 × 480** and **488 × 480** with a 32 px gap. The second row starts at y=844. At 768 px, the panels measure **410 × 450** and **286 × 450** with a 24 px gap. At 390 px, each is **358 × 380** in one column.
- [Measured reference](reference.json) and [position and size deltas](comparison.json): all four panel rectangles matched at 1440, 1280, 1024, 768 and 390 px. At 320 px, the shorter heading uses two lines instead of three. All four panels start 36 px earlier, with the same dimensions and gaps.
- The original header, pill action, text insets, corner radius and alternating device placement are retained. Muted panel tints replace saturated fills, with SlideForge’s Bricolage Grotesque and Geist. The laptop captures align to the lower right; the phone captures sit at bottom center. More of each screen is visible vertically so the photographs, worksheet and outline are readable. The cards are static. No autoplay, additional tabs or video.
- The visual review moved the desktop device edge to 27% of the wide panel, reduced the phone width, brought the outline and page reference higher in the phone crop and corrected tablet text wrapping. The full-color screenshots use the same assets in both modes. [All 24 sampled image interiors](comparison.json) were pixel-identical across modes.

## Where the visuals came from

The *Alpine summer* example uses a new isolated local session with four processed files: a sample PDF, a workbook and two photographs. **The outline and AI examples are prepared illustrations.** The local test provider ran the planning flow; the prepared plan was saved through SlideForge’s presentation API. Uploads, extraction, the editor, deterministic Quality check, export and download ran in the application.

| Panel | Original browser capture | Shipped asset |
| --- | --- | --- |
| Design every detail. | [Cinematic cover, Design panel and layout controls](source-design.webp) | [Editor](../../client/src/components/landing/assets/capability-editor.webp) |
| Built from your sources. | [Bookings.xlsx, extracted rows and cells](source-inspector.webp) | [Inspector](../../client/src/components/landing/assets/capability-sources.webp) |
| Intelligent presentation planning. | [Five-slide outline and supporting references](source-outline.webp) | [Outline with a photo crop from the cover](../../client/src/components/landing/assets/capability-plan.webp) |
| Present with confidence. | [Final slide, Quality report and export command](source-review.webp) | [Review](../../client/src/components/landing/assets/capability-review.webp) |

The four WebPs use cropped browser screenshots in device frames. The photography comes from Unsplash: [lake crossing](https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1) and [golden hour](https://images.unsplash.com/photo-1470252649378-9c29740c9fa8) · [License](https://unsplash.com/license). All assets are served locally.

[Downloaded PowerPoint](alpine-summer.pptx) · [Package inspection](export.json): five slides, editable title text, two embedded JPEGs, a native chart and an Excel workbook with monthly guest counts of 126, 179, 235 and 298. The August figure matches the [verification example](verification-light-1440.png).

## Technical checks

| Check | Result |
| --- | --- |
| Build, from `client/` | `npm exec -- tsc --noEmit` passed. [Vite production build](build.txt) passed. Landing route JS 18.41 kB and CSS 7.19 kB gzip, excluding shared chunks. |
| [Homepage regressions](tests.txt) | `npm run test:homepage` — **21/21 passed**, including guest and signed-in routes, workflow playback and navigation, deep links, source evidence, keyboard and touch, gallery, FAQ, WebGL fallback and reduced motion. Initial unique JS + CSS: 174.00 kB gzip. |
| [Preservation and layout](browser-audit.json) | **0 changed pixels** from page top to the Features boundary in 12 before/after pairs, including the navbar, hero, supported files and paused How It Works. Chromium 159 tested 17 widths from 320 to 1920 px in light and dark: **34 layouts**, zero recorded page errors, text/image overlaps, horizontal overflow or changes in section height after the images loaded. |
| Loading | Four WebPs total **358,884 bytes**. The section attaches images within 480 px of the viewport, then uses native lazy loading. No initial image requests on the six screenshot sizes. The 940 × 980 layout was already within the prefetch margin. |
| [Section accessibility](browser-audit.json) | **34 scoped axe scans**, zero violations and zero incomplete checks. Keyboard focus: [light](verify-focus-light.png) · [dark](verify-focus-dark.png). |
| [Source example](dialog-audit.json) | Six more axe scans with the dialog open: zero violations. The two desktop scans could not infer contrast behind the native modal. A [separate computed-color check](dialog-contrast.json) found minimum text contrast of **8.06:1** light and **9.25:1** dark. Escape and touch Close returned focus. [Desktop dark](verification-dark-1440.png) · [Phone light](verification-light-390.png) · [Phone dark](verification-dark-390.png) · [320 light](verification-light-320.png) · [320 dark](verification-dark-320.png). |

Mobile checks used Chromium touch emulation. Physical phones, Firefox, Safari, manual screen-reader use and opening the export in desktop PowerPoint were not verified.

## Stage 4 files

| Path | Work |
| --- | --- |
| `client/src/components/ui/block-portfolio-9.tsx` | UIAble component, four capabilities, image loading, review anchors and source example. |
| `client/src/components/ui/demo.tsx`, `client/src/components/ui/uiable-LICENSE.txt` | Default `Preview` example and MIT attribution. |
| `client/src/components/landing/ProductTour.jsx` | Mounts `Portfolio9` in place of the rotating section. |
| `client/src/components/landing/landingContent.js` | Removed obsolete feature-tab fixtures. |
| `client/src/components/landing/landing.css`, `client/src/components/landing/landingMotion.css` | Scoped panel colors, heading and action sizing; removed the previous tabs, progress timer and transitions. |
| `client/src/components/landing/assets/capability-{editor,sources,plan,review}.webp` | Four optimized local device visuals. |
| `client/test/homepage.test.mjs` | Tests the new grid, deferred requests, stable gallery position, source navigation, evidence and focus return. |
| `artifacts/homepage-stage-4/` | Local review images, comparisons, logs and example export. |

The Vite and TypeScript alias `@/components/ui` already resolves to `client/src/components/ui`. Tailwind 4 runs via Vite, with global styles in `client/src/index.css`. The supplied registry dependency is a button. The existing `Button.jsx` supplies both the native close button and shared anchor styles. No new package, provider or route was needed. For future shadcn registry setup, `npx shadcn@latest init` from `client/` can create `components.json`; use `src/index.css`, `@/components` and `@/components/ui`. This initializer was not run.

## References and review

- [Portfolio Showcase Grid on 21st.dev](https://21st.dev/@uiable/components/block-portfolio-9) · [UIAble original demo](https://cdn.21st.dev/uiable/block-portfolio-9/default/bundle.1790086682734-33f0427f-21b1-4e8b-a623-f01c78afd196.html) · [Free TSX](https://uiable.com/r/block-portfolio-9.json) · [MIT terms](https://uiable.com/legal/license). Used the supplied component and public source. The 21st.dev free retrieval allowance was exhausted. A generic public-pattern check flagged hover scaling; the final static pattern had no findings.
- [Hairline button](https://hairlineui.com/ui/button) and [Astryx Grid](https://astryx.atmeta.com/components/Grid) informed action semantics and responsive checks. MotionSites was part of the earlier free-reference review. Browse inspected the original and local page; local Playwright and Sharp handled the captures, visual comparison and image processing. Generated images and video were unnecessary.
- Hallmark, Taste and Unslop informed the visual review against the approved homepage and dashboard. Taste reported no section findings. Hallmark rendered five views; it flagged density at y=4650, below Features in the existing examples area, plus global typography and hero/control-size heuristics. Those are outside the selected section.

All work is local. No commit, push or deployment. **Awaiting explicit Stage 4 visual approval.**
