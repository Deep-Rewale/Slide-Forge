# SlideForge: Editorial Monochrome

**[Open the interactive local review](http://127.0.0.1:5191/review/)** · [Existing homepage baseline](http://127.0.0.1:5192/) · [Proposed token sheet](tokens.css) · [Browser verification](verification.json)

Select a concept, **Light / Dark / System**, and **Auto width / Desktop / Mobile** in the review header. The overview, presentation and source navigation, search, sort, filters, cover previews, menus, activity, file selection and editor controls are interactive. The component screen exposes loading, empty and recoverable error states. Before & After pairs captures of the current homepage and dashboard with the proposal.

The review is separate from the app routes. It uses Phase 8’s actual rendered slides from fictional decks and clearly identified sample metadata. Selecting files reads their names and sizes in memory only; creating a draft, opening a profile, reviewing a slide, exporting and signing in do not call the live API. The verification server uses the existing Vite install, binds only to loopback, and blocks live API calls. To reopen it after a restart, run `node artifacts/editorial-review/serve.mjs` from the repository root.

## Recommendation

**Choose A, Signal Studio.** The homepage’s dark signal artwork becomes a compact creation surface anchored by real presentation work. It offers a clear start for a new presentation while leaving recent work one scroll away. Use C’s list view as the compact option in the same workspace. Choose B as the primary view only if browsing a large visual library is more important than starting from source files.

| Concept | Desktop | Mobile | Design review |
|---|---|---|---|
| **A — Signal Studio** | [Light](screenshots/signal-studio-light.png) · [Dark](screenshots/signal-studio-dark.png) | [Light](screenshots/signal-studio-mobile.png) | Strongest connection to the homepage: one ink-black working surface, a single creation CTA, and a real slide as the visual signature. Tightened the feature’s height and put search beside the gallery heading so recent work starts higher. |
| **B — Presentation Atelier** | [Light](screenshots/presentation-atelier-light.png) · [Dark](screenshots/presentation-atelier-dark.png) | [Dark](screenshots/presentation-atelier-mobile.png) | Largest cover previews, best for visual browsing and theme exploration. The featured area uses a different sample from A, and its height was capped so the gallery follows sooner. This costs more vertical space than A or C. |
| **C — Adaptive Workspace** | [Light](screenshots/adaptive-workspace-light.png) · [Dark](screenshots/adaptive-workspace-dark.png) | [Light](screenshots/adaptive-workspace-mobile.png) | Search and sorting lead directly to readable rows with compact slide covers. No metrics, hero or presentation cards inside panels. The narrow view stacks controls instead of crushing columns. Less expressive than A as the first-run experience. |

| Other surfaces | Preview captures |
|---|---|
| Homepage | [Before](screenshots/homepage-before.png) · [Monochrome](screenshots/homepage-monochrome.png) · [Opening sequence](screenshots/homepage-opening.png) · [Paper section](screenshots/homepage-paper-section.png) · [Mobile](screenshots/homepage-mobile.png) |
| Authentication | [Login light](screenshots/login-light.png) · [Login dark](screenshots/login-dark.png) · [Registration dark](screenshots/registration-dark.png) · [Mobile](screenshots/auth-mobile.png) |
| Editor | [Light](screenshots/editor-light.png) · [Dark](screenshots/editor-dark.png) · [Mobile](screenshots/editor-mobile.png) |
| Shared system | [Components and modes](screenshots/component-showcase.png) · [Before & After](screenshots/before-after.png) |

## Current-site audit

| Route or layer | Finding |
|---|---|
| `/` | The structure and pacing are strong: opener, hero, workflow, feature evidence, gallery, FAQ and closing. Purple is carried by gradients, shadows, borders, text, and SVG stops as well as Canvas particles and WebGL shaders. The current implementation uses Lenis, Canvas 2D, a lazy WebGL field and a Three.js deck ribbon. No GSAP or model files were found in the active landing route; retain the actual scene geometry, assets and choreography. |
| `/dashboard` | Search and status filters work, and project creation and deletion are available. The large decorative iris competes with creation; the register is text-first, and the recent list gets up to three summaries from only the latest project. There is no gallery thumbnail or notification feed. |
| `/projects/:projectId` | Upload, parsing progress, source inspection and presentation planning already belong to this workspace. Keep validation, polling, permissions and ownership intact. A dashboard entry point can reuse this flow instead of creating a parallel uploader. |
| `/login`, `/register` | Two-panel flow, accessible password reveal and Google controls are already in place. The hardcoded auth panel and button colors need token mapping; preserve the split and Google’s mark, typography and colors. No password-recovery route was found. |
| `/presentations/:presentationId` | Editor chrome has its own hardcoded purple borders, gradients, focus styling and export glow. `SlideCanvas.jsx` separately derives `--deck-*` content colors from the deck’s theme. Restyle the shell and panels; keep slide renderers and theme content out of the conversion. |
| Account controls, route loader, `*` | Account settings and linking are available through the workspace menu. No separate profile/settings route was found. Route loaders, account dialogs, the 404 and all empty/error/retry states need palette checks in both modes. |
| Shared styling | `index.css` hardcodes `color-scheme: dark` and carries violet `brand` and `ember` scales. `studio.css` contains 90 hex occurrences and 11 gradients; landing scripts/styles contain 358 hex occurrences and 53 gradients. These are inventory counts, not counts of defects: some are slide content or functional feedback. Audit state colors, SVG fills, canvas draw colors and WebGL edge materials separately. |

## Design assessment

**Hallmark:** Use a clear first action, hierarchy through scale instead of weight or decoration, and genuine product material. The signature is a numbered title slide, presented as a proof in A, a gallery piece in B, and a compact visual index in C. No borrowed marketing claims, decorative statistics or fabricated metrics. The review contrasts editorial Instrument Serif with Space Grotesk controls, keeps usable keyboard focus, and uses reduced-motion fallbacks. The approved homepage layout remains intact even where a generic audit recipe would prefer a different composition.

**Unslop:** Product: turn sources into editable presentations. Character: precise, quietly cinematic. Visual world: an editorial desk with proof sheets and silver hardware. Rich moments: the homepage's existing rim and the deck covers. Signature: a compact slide number next to a real cover. The review removes the dashboard’s ornamental orb, tinted borders and gradients in app chrome; replaces arbitrary tinted copy with three text roles; consolidates controls into one row; uses small radii and quiet dividers; and lets status colors carry meaning. The auth preview keeps its split with fewer distractions; the editor uses flat neutral surfaces so the slide is still the focal point.

The landing preview overrides only palette and selected decorative materials in the existing sources at serve time. The plate remains cinematic, Supported files gives the page a warm-paper interval, and the loader, existing render paths and gallery content still run. A presentation thumbnail, image, chart or third-party asset is not a branding surface.

## Tool usage and retrieved references

| Tool | What was actually retrieved or run | How it was used |
|---|---|---|
| Hairline UI MCP | [Button](https://hairlineui.com/ui/button), [Input](https://hairlineui.com/ui/input), [Search Input](https://hairlineui.com/ui/search-input), [Filter Bar](https://hairlineui.com/ui/filter-bar), [Sidebar](https://hairlineui.com/ui/sidebar), [Dropdown Menu](https://hairlineui.com/ui/dropdown-menu), [Dialog](https://hairlineui.com/ui/dialog), [Tooltip](https://hairlineui.com/ui/tooltip), [Empty State](https://hairlineui.com/ui/empty-state), [Drop Zone](https://hairlineui.com/ui/drop-zone), [Data Table](https://hairlineui.com/ui/data-table), icon lookup, and [Status Button](https://hairlineui.com/ui/status-button) source. | Derived the quiet action hierarchy, short press motion, icon naming, in-place control states, upload rows and menu pattern. Used simple controls appropriate to this review; no shadcn initialization or component installation. |
| Astryx MCP + CLI | MCP Dialog, Tooltip, Button, Table, SideNav and MobileNav; CLI `component SideNav`, `docs tokens` and `docs color`; MCP theme, typography and layout docs. [Official docs](https://astryx.atmeta.com/docs/cli). | Semantic surface, text, focus and status roles; native dialog semantics, focus restoration, separately named icon controls, and adaptable navigation. Kept SlideForge’s stack instead of installing Astryx Core or StyleX. |
| 21st.dev MCP | Searches included dashboard workspace, slide gallery, drag and drop, sidebar, button motion, search, authentication, loading and mobile navigation. Selected references: [Portfolio Gallery](https://21st.dev/@isaiahbjork/components/portfolio-gallery), [File Drop](https://21st.dev/@infiniterraetincelle/components/file-drop), [Animated Sidebar](https://21st.dev/@sarmaasis/components/animated-sidebar), [Command Search](https://21st.dev/@arihantcodes_1f7b8c4d/components/command-search), [Split Sign In](https://21st.dev/@diarmuradi/components/sign-in-3), [Pop Button](https://21st.dev/@tom_ui/components/pop-button), [Skeleton](https://21st.dev/@hero_ui/components/skeleton). | Used image-first browsing cues for B, pinned search and quiet sidebar structure for C, compact feedback for upload, and stable loading geometry. Used free search only; no code unlock, generation, publishing or upload. |
| Hallmark | Loaded the installed skill and its direction reference; reviewed all three concepts against app scope and ran `sloplint` in Chromium. | Removed excess explanatory copy, made the actual deck the visual signature, strengthened control boundaries, and changed wrapped duplicate title buttons to normal headings with a separate named cover control. |
| Unslop | Loaded the complete skill and checked the three dashboards, homepage, auth, editor and shared controls against its audit references. | Removed product-agnostic decoration, reduced stacked panels, aligned repeated controls, and kept distinctive material in the genuine slide artwork. |
| MotionSites (additional) | Reviewed both catalog parts and surfaced nine free references, including [Vesper](https://motionsites.ai/?prompt=agent-wave), [Cast](https://motionsites.ai/?prompt=cast-and-render), and [Atrium](https://motionsites.ai/?prompt=atrium-mtl). | Compared silver-on-black atmosphere and paper-led contrast. Used no template code, media or Studio saves. |

## Proposed tokens

| Role | Light | Dark |
|---|---|---|
| Page / primary surface / secondary surface | `#F7F7F5` / `#FFFFFF` / `#EFEFEC` | `#0D0D0D` / `#181818` / `#222222` |
| Main / secondary / muted text | `#0D0D0D` / `#646464` / `#6B6B6B` | `#F7F7F5` / `#A1A1A1` / `#949494` |
| Structural rule / visible control edge / focus | `#E5E5E5` / `#858585` / `#454545` | `#303030` / `#737373` / `#D4D4D4` |
| Primary action / text | `#0D0D0D` / `#FFFFFF` | `#F7F7F5` / `#0D0D0D` |
| Success / warning / error / info | `#176044` / `#754811` / `#A22628` / `#214E78` | `#A6DBC0` / `#E5C48C` / `#FFBDBB` / `#A6CBE9` |

The light muted token is deliberately darker than `#858585` so smaller text remains legible. Use the light structural border for dividers, a stronger border when it defines a control, and a separate visible focus ring. Keep text or icons alongside semantic statuses. Use a 44px target for primary controls and restrained opacity/transform motion. Keep the intentionally dark landing plate and the fixed light editorial section independent of the app’s theme preference.

## Verification

- **48 viewport checks** across eight review screens at 1920, 1440, 1280, 820, 390 and 320 px; no horizontal overflow. **16 axe WCAG 2/2.1 A/AA scans** returned no violations in the tested desktop and mobile states. Keyboard tests covered modal Escape and focus return. Automated checks are not a full assistive-technology audit.
- **Hallmark render checks:** all three concepts passed the Floor scan in Chromium with no reported failures. Tightened the preview header’s field boundaries and removed duplicate title controls after the first scan.
- **Browser interaction checks:** concept previews; search, filter and sorting; grid/list; sample draft and activity; local file selection/removal; loading, empty and error states; auth modes; editor selection, zoom and export preview; saved appearance and OS preference. The monochrome homepage opener reached 100%, and the 390px homepage passed mobile navigation, gallery dialog, file filter and FAQ checks.
- **Preview footprint:** about 18 KB gzip-equivalent for the standalone HTML, JS and CSS, plus 125 KB total for eight 768px presentation images. Offscreen covers are lazy-loaded, no runtime component libraries were added, and only the homepage preview loads the existing WebGL code. This is an artifact-size check, not a production performance benchmark.

## After visual approval: implementation plan

1. **Tokens and first paint** — add a small shared token stylesheet and appearance initialization in `client/index.html`; map the `@theme` utilities in `client/src/index.css` onto those roles. Add a keyboard-accessible appearance control to `client/src/layouts/AppLayout.jsx` and check its behavior in auth and editor chrome. Keep preference local to the browser. Use compatibility fallbacks for the repo’s supported browser baseline, rather than assuming the prototype’s `light-dark()` is available everywhere.
2. **Homepage** — update presentation colors in `client/src/components/landing/{landing.css,landingMotion.css,workflow.css,deckRibbon.css,opener.css,faq.css,footer.css}` and decorative color values in `ProductHero.jsx`, `LandingOpener.jsx`, `Closing.jsx`, `Faq.jsx`, `DeckRelay.jsx`, `axonRenderer.js`, and `deckRibbonRenderer.js`. Replace the review-only color transform with explicit semantic values. Keep existing assets, renderer geometry, texture colors, link targets and timings.
3. **Dashboard and source entry** — update `client/src/pages/DashboardPage.jsx`, `client/src/studio.css` and the existing shared components. Use current project/presentation requests to load recent covers progressively with bounded queries; defer fetching plans for offscreen or unopened projects. Reuse the existing slide preview/resolution path for real first-slide rendering and reserve its 16:9 space. If a plan isn’t available, show a truthful draft placeholder. Use existing project creation/upload routes. A complete cross-project gallery and server notification feed are not provided by the current API; the demo activity UI is not a proposed new backend.
4. **Shared controls and account surfaces** — update `client/src/components/ui/`, `client/src/components/files/UploadDropzone.jsx`, `client/src/layouts/AuthLayout.jsx`, `client/src/pages/{LoginPage,RegisterPage,ProjectPage,NotFoundPage}.jsx` and account dialog styling as needed. Preserve providers, routing, callbacks, loading and error handling.
5. **Editor shell and checks** — update `client/src/components/presentation/{workspace.css,design.css}` and nearby chrome components where semantic markup needs it. Keep `slideColors()`, deck fonts, slide data, design rules, layout geometry, workers, export and all authentication rules unchanged. Run the build, homepage and editor regressions, auth browser tests, visual diffs across modes and widths, and focused checks that slide content is unchanged.

This review itself changed only `AGENTS.md` and files in `artifacts/editorial-review/`. No application code, dependency manifest, API, slide theme, or release was changed.
