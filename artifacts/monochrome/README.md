# SlideForge · visual approval

**24 December 2026** · [Open the application](http://localhost:5173/) · [Go to the walkthrough](http://localhost:5173/#how-it-works) · [Sign in](http://localhost:5173/login) · [Dashboard](http://localhost:5173/dashboard)

The modernization is in the existing React application. The approved dashboard supplied the visual reference. This folder contains **149 local images** including the original screens, responsive captures and four side-by-side comparisons. The signed-in screens use local data or disposable test accounts.

**Review first:** [Desktop before and after](before-after.png) · [Phone before, light and dark](phone-comparison.png) · [All four walkthrough steps](walkthrough.png) · [Editor in both modes](editor-comparison.png)

![Original and redesigned desktop homepage](before-after.png)

**Verification:** production build passed, 49 distinct regression tests passed, and 110 automated accessibility scans reported no violations in the tested states. **Live limitation:** the local server reports `openai` with `ai.configured: false`. It cannot generate a new AI plan. The brief explains this and preserves saved sources. Planning, generation and PowerPoint download passed using the repository's isolated test provider.

## Homepage

| Viewport | Before | Full page, light | Full page, dark | First screen, light / dark |
| --- | --- | --- | --- | --- |
| 1440 × 900 | [Desktop](before-1440.png) | [Light](home-light-1440.png) | [Dark](home-dark-1440.png) | [Light](hero-light-1440.png) / [Dark](hero-dark-1440.png) |
| 768 × 1024 | — | [Light](home-light-768.png) | [Dark](home-dark-768.png) | [Light](hero-light-768.png) / [Dark](hero-dark-768.png) |
| 390 × 844 | [Phone](before-390.png) | [Light](home-light-390.png) | [Dark](home-dark-390.png) | [Light](hero-light-390.png) / [Dark](hero-dark-390.png) |

The full-page captures use reduced motion so every section is visible together. With motion enabled, a skippable first-visit opener assembles into the architectural deck. It waits for the image and fonts, releases on timeout, and skips repeat visits in the same session, deep links and reduced-motion visits. The example gallery and closing visual load separately.

- **Opening:** [before](before-loader.png) → [desktop](opener-1440.png) / [phone](opener-390.png). [Original hero](before-hero.png) → [normal motion, desktop](motion-hero-1440.png) / [phone](motion-hero-390.png).
- **Hero and navigation:** the supplied reference informed the split composition and overlapping presentation sheets. The primary action leads to registration for guests and the dashboard for signed-in users. The sticky navigation follows manual scrolling without rewriting deep links. [Mobile menu](mobile-menu.png) · [Form & Space](hero-light-1440.png) · [Light and shadow](sample-2.png) · [Materials](sample-3.png).
- **Content order:** the file filters follow the hero directly. At 1440px the hero ends at about 719px, down from 988px, bringing formats into the first screen. The full-page desktop captures measure 7,185px before and 5,423px after; phone captures measure 6,628px and 5,317px.
- **Features:** [Sources](features-sources.png) · [Planning](features-planning.png) · [Editing](features-editing.png) · [Review](features-review.png). Local theme previews retain their original styling. The [evidence example](source-1440.png) distinguishes source facts, AI summaries and recommendations, including on [phones](source-390.png).
- **Examples and closing:** eight full-color examples open a preview and outline. [Gallery in motion](motion-gallery.png) · [Desktop dialog](gallery-dialog-1440.png) · [Phone dialog](gallery-dialog-390.png) · [Closing CTA and footer](motion-closing.png). The FAQ uses keyboard-operable disclosures. The former purple footer video and halftone decoration are out of the page.

## How it works

![Four phone walkthrough states](walkthrough.png)

| Live step | Desktop light / dark | Phone light / dark |
| --- | --- | --- |
| [01 Upload your files](http://localhost:5173/#story-upload) | [Light](workflow-upload-light-1440.png) / [Dark](workflow-upload-dark-1440.png) | [Light](workflow-upload-light-390.png) / [Dark](workflow-upload-dark-390.png) |
| [02 Check what AI found](http://localhost:5173/#story-understand) | [Light](workflow-understand-light-1440.png) / [Dark](workflow-understand-dark-1440.png) | [Light](workflow-understand-light-390.png) / [Dark](workflow-understand-dark-390.png) |
| [03 Generate your slides](http://localhost:5173/#story-create) | [Light](workflow-create-light-1440.png) / [Dark](workflow-create-dark-1440.png) | [Light](workflow-create-light-390.png) / [Dark](workflow-create-dark-390.png) |
| [04 Customize and export](http://localhost:5173/#story-export) | [Light](workflow-export-light-1440.png) / [Dark](workflow-export-dark-1440.png) | [Light](workflow-export-light-390.png) / [Dark](workflow-export-dark-390.png) |

The same illustrative quarterly review runs through each step. Follow West's 84 units from `Q2!F18` to the chart, then see a changed design and the editable `.pptx` destination. The controls inside the illustration explain the workflow; actual uploads and exports happen in the signed-in workspace.

The old timed relay used React and CSS effects. The replacement uses native links, React state and a short CSS transition. There is no timed progression, scroll lock, pinned section, canvas, video, Three.js or WebGL in the walkthrough. Tap a step, or move focus with the arrow keys, Home or End and press Enter. Back/Forward restores the selection, `#story-edit` opens step four, and `#story-refine` opens Review. Reduced motion removes the transition. [Normal desktop](motion-workflow-1440.png) · [Normal phone](motion-workflow-390.png).

## Application screens

Each cell links to **light / dark**. Authentication, recovery, the dashboard and source workspace are standard application routes. Protected routes redirect guests to sign-in.

| Screen | Desktop | Tablet | Phone |
| --- | --- | --- | --- |
| Sign in · [before](before-login.png) | [Light](login-light-1440.png) / [Dark](login-dark-1440.png) | [Light](login-light-768.png) / [Dark](login-dark-768.png) | [Light](login-light-390.png) / [Dark](login-dark-390.png) |
| Register · [before](before-register.png) | [Light](register-light-1440.png) / [Dark](register-dark-1440.png) | [Light](register-light-768.png) / [Dark](register-dark-768.png) | [Light](register-light-390.png) / [Dark](register-dark-390.png) |
| Recovery · [before](before-not-found.png) | [Light](not-found-light-1440.png) / [Dark](not-found-dark-1440.png) | [Light](not-found-light-768.png) / [Dark](not-found-dark-768.png) | [Light](not-found-light-390.png) / [Dark](not-found-dark-390.png) |
| Dashboard | [Light](dashboard-light-1440.png) / [Dark](dashboard-dark-1440.png) | [Light](dashboard-light-768.png) / [Dark](dashboard-dark-768.png) | [Light](dashboard-light-390.png) / [Dark](dashboard-dark-390.png) |
| Project | [Light](project-light-1440.png) / [Dark](project-dark-1440.png) | [Light](project-light-768.png) / [Dark](project-dark-768.png) | [Light](project-light-390.png) / [Dark](project-dark-390.png) |
| Editor | [Light](test-editor-light-1440.png) / [Dark](test-editor-dark-1440.png) | [Light](test-editor-light-768.png) / [Dark](test-editor-dark-768.png) | [Light](test-editor-light-390.png) / [Dark](test-editor-dark-390.png) |

**Account and creation:** [Account menu](account.png) · [Connection settings](settings.png) · [New presentation](creation.png) · [Theme gallery](themes.png) · [Brief](planning-1440.png) / [phone](planning-390.png). The local review account has three projects and no finished presentations. The [approved dashboard record](../dashboard-review/README.md) includes the earlier upload, progress, filter, error and retry captures.

**Source inspector:** [Text](inspector-text-1440.png) · [Source references](inspector-sources-390.png) · [Tablet metadata](inspector-details-768.png) · [320px metadata](inspector-details-320.png). The inspector now sizes tabs and metadata to the width of its panel. This fixes the cut-off last tab on phones and single-character metadata wrapping in the tablet split view.

**Populated states:** `test-` and `review-` captures use the real frontend with disposable fixtures. [Empty account](test-empty.png) · [Populated light](test-covers-light.png) / [dark](test-covers-dark.png) / [phone](test-covers-phone.png) · [List view](test-presentations-list.png). The signed-in dashboard keeps its layout, library, navigation, filters and upload entry points.

![The editor changes appearance while the slide keeps its theme](editor-comparison.png)

| Editor area | Captures |
| --- | --- |
| Additional widths | 1024px [light](test-editor-light-1024.png) / [dark](test-editor-dark-1024.png) · 320px [light](test-editor-light-320.png) / [dark](test-editor-dark-320.png) |
| Design and layout | [Layout](test-layout.png) · [Design](test-design.png) · [Switch theme](test-editor-themes.png) · [Phone design](test-phone-design.png) · [Phone gallery](test-phone-themes.png) · [Regenerate](test-regenerate.png) |
| Slides and evidence | [Title](review-native-title.png) · [Text](review-native-text.png) · [Chart](review-native-chart.png) · [Table](review-native-table.png) · [Process diagram](review-native-process.png) · [Image](review-native-image.png) · [Picture controls](review-pictures.png) · [Conclusion](review-native-conclusion.png) · [Citations](review-citations.png) · [Speaker notes](review-speaker-notes.png) |
| Quality and AI review | [Inspector](test-quality.png) · [Completed analysis](test-analysis.png) · [Critique](test-critique.png) · [Finding](review-critique-finding.png) · [Proposed change](review-refinement.png) / [phone](review-refinement-phone.png) |
| Checkpoints and export | [History](review-history.png) · [Checkpoint form](test-version-history.png) · [Export details](test-export-details.png) |

## Design system and preservation

- Main canvas `#FFFFFF`, secondary surfaces `#F7F7F7`, primary text `#0D0D0D`, secondary text `#646464`, dividers `#E5E5E5`. Primary actions use white on near-black; secondary actions use dark text on white. Focus, hover and active states use neutral contrast. Success, warning and error retain semantic color.
- The dashboard retains its approved scoped `#F7F7F5` background. [Computed dashboard colors](production.json) include both modes. New users start in light mode. The shared appearance provider honors the dashboard preference, synchronizes other tabs, and follows OS changes in System mode.
- Bricolage Grotesque for headings, Geist for interface text and Geist Mono for file metadata, counters and shortcuts. The homepage title fits two lines at every audited width. The three existing local font files total 184,076 bytes. [Bricolage license](../../client/src/assets/fonts/Bricolage-OFL.txt) · [Geist license](../../client/src/assets/fonts/Geist-OFL.txt).
- Presentation styles remain independent of the interface. Six sampled first slides retained identical backgrounds and text families after appearance changes. The selected cover matched its editor slide. Production exposed all 14 themes. No presentation theme, generation, history, authentication, OAuth, extraction, worker, analysis, refinement or export implementation was changed in this pass.

## Verification and performance

**Alignment:** VS Code, OpenCode and the Vite process resolve to `C:\Users\Welcome\Downloads\SlideForge`. Git reported one worktree on `main`, HEAD `3d578ee45501bc3ae425c7a2967d346d4abf75c2`. The local Vite URL returned HTTP 200. The homepage is `App.jsx` → `LandingPage.jsx`; no preview-only routes were added.

| Test or audit | Result |
| --- | --- |
| [Production build](build.txt) | `npm.cmd run build` in `client/` passed. 774 modules. Homepage route chunks: 14.72 kB JS and 7.48 kB CSS gzip per Vite. |
| [Homepage](homepage-tests.txt) | 18/18. Navigation, fragments, sample deck, keyboard, touch, opener readiness/timeout, walkthrough, features, gallery, FAQ, motion changes, WebGL fallback, appearance and protected routes. |
| [Quality, fixes, critique and refinement](quality-tests.txt) | 16/16. Loading, unavailable provider, retries, stale data, conflict handling, acceptance, rejection, undo/redo, resizing and phone controls. |
| [Authentication, designs and history](design-regressions.txt) | 14/14. Password account round-trip, Google UI/linking states, saved destination, design reviews, native export and checkpoint restore. [History rerun](history-tests.txt) 2/2 after export-dialog refinement, counted once. |
| [Stage J production browser](release-tests.txt) | 1/1. Registration, real source processing, isolated planning, premium and standard compositions, native chart/table/picture and notes checks, and 60-slide editor, design review and export. |
| [Layout matrix](audit.json) | Six routes × 1440, 1280, 1024, 768, 390 and 320px × two modes = 72 layouts. No document overflow, flagged control overflow or unexpected runtime errors. 21 interaction checks and 56 axe scans. [Final homepage recheck](audithome.json) repeated all 12 homepage layouts and 22 scans after the navigation fix. |
| [Library and editor](test-covers.json) | 28 axe scans. Upload → project → plan → generation → download yielded a 147,793-byte `.pptx` with ZIP signature. Verified filtered Back navigation and focus, list/grid, deletion, 12 initial project requests plus three on demand, peak concurrency three, and no clipped audited editor groups. |
| [Source inspector](inspector.json) | 12 axe scans across four widths. Text, Sources and Details fit; Close or Escape restored focus to the original Inspect button. |
| [Populated slides](review-sources.json) and [AI review](review-editor.json) | 11 + 3 axe scans. Fixed chart/table accessible names and increased remove-row targets to 32px, 44px on coarse pointers. Verified populated notes, citations, source pictures, history, critique and refinement. |

The 110 scans count the latest result for each audited state, excluding repeat homepage runs. They use axe-core WCAG A/AA tags through 2.2 in local Chromium. Keyboard and touch-emulation checks supplement automated scans. Expected signed-out API responses and controlled conflict/error cases appear in the test logs. Physical devices, other browser engines, a screen-reader session, a live third-party Google consent round trip, live AI responses and desktop PowerPoint rendering were not verified.

### Production static assets

| First load | HTML | JavaScript | CSS | WOFF2 | WebP | Total bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage, desktop | 672 | 153,769 | 19,026 | 184,076 | 110,892 | **468,435** |
| Homepage, touch phone or reduced motion | 672 | 147,680 | 18,799 | 184,076 | 110,892 | **462,119** |
| Dashboard, review account | 672 | 145,355 | 16,560 | 184,076 | 50,110 | **396,773** |

[Homepage measurements](landing-production.json) · [Dashboard measurements](production.json). Chromium loaded built files locally. Totals sum unique requested assets with gzip applied to HTML, JS and CSS, and actual file sizes for fonts and images. They exclude API responses, HTTP headers and network latency.

Selecting all four walkthrough steps required **no additional static assets** in the measured runs. The gallery's 119.97 kB gzip renderer and the closing Axon scene are deferred. Neither was requested through the walkthrough or on the reduced-motion pass. Feature tabs retained a consistent section height of 616px on desktop and 810px on phone.

The local desktop first-contentful paint was 168ms. On a new normal-motion visit the opener released the page after 3.87s including the animation. On the phone run, Skip intro released it at 1.03s. Reduced-motion runs reached the page at 103ms desktop and 118ms phone. These are single local observations, not field performance estimates.

## Reference and review record

| Resource | How it influenced the result |
| --- | --- |
| Hallmark | Used the approved dashboard and supplied reference for composition, heading scale and whitespace. [Render review](hallmark.json) raised two failure heuristics: density around examples/FAQ and hidden text. The example slides carry their own labels and the FAQ is collapsed. Inactive feature panels are intentionally inert and invisible in a shared grid cell to prevent layout jumps. The visual review retained large deck targets and the compact login form. |
| Taste Skill 2.6.0 and Taste Copywriting | Local style and page inspection informed line lengths, responsive hierarchy, keyboard return and shorter action-oriented copy. [Findings](audithome.json) include two remaining mono gallery indexes, section depth on compact screens and development payload size. Kept the two technical indexes; measured the actual production build separately. |
| Unslop | Compared original and final local screenshots. Removed duplicate introductions, purple ornament and redundant labels, retained color in the slides, and corrected mobile spacing, control contrast, the current-section indicator and inspector layout. |
| Hairline UI MCP | Reviewed free navigation, dropdown, button, input, dialog, sign-in, accordion, steps, progress, drop-zone and icon patterns. Applied keyboard dismissal, focus, selected-state and upload-feedback conventions using SlideForge controls. |
| Astryx MCP and CLI | Used `astryx search "responsive navigation"`, `astryx component Collapsible --dense` and `astryx docs layout --dense`, plus MCP guidance on walkthroughs, focus and tokens. Applied disclosure semantics, responsive stacking and shared state colors. |
| 21st.dev MCP | [Cursor navigation](https://21st.dev/community/sites?site=cursor.com&section=01-section), [Screen Studio hero](https://21st.dev/community/sites?site=screen.studio&section=01-section), [Productboard workflow](https://21st.dev/community/sites?site=www.productboard.com&section=07-section), [Baseten footer](https://21st.dev/community/sites?site=www.baseten.co&section=06-section), [accordion](https://21st.dev/@wensity/components/accordion) and [sign-in](https://21st.dev/@diarmuradi/components/sign-in-3) informed navigation density, the product example, step/preview pairing, grouped links and form hierarchy. Free source access hit the two-unlock limit. Preview research and checks of generic, non-private control patterns worked. |

Free MotionSites references were reviewed for motion and composition. The [architectural photograph](https://images.unsplash.com/photo-1487958449943-2429e8be8625?w=1200&q=85&fit=crop&h=760&fm=webp&sat=-100) is a local 99,738-byte WebP reused by the hero and authentication layouts. No paid resources or additional frontend dependencies were needed. Private code, credentials and authenticated captures stayed local.

## Changed-file inventory

This list describes the modernization pass. The worktree already contained substantial changes, including the dashboard, test infrastructure, backend and assets; the full Git diff against HEAD includes that earlier work. Paths below are relative to `client/src/` unless indicated.

| Area | Files |
| --- | --- |
| Guidance, app and tokens | Root `AGENTS.md` (permanent frontend workflow), `client/index.html`, `App.jsx`, `index.css`, `studio.css`, `components/ui/Appearance.jsx` |
| Pages and layouts | `pages/LandingPage.jsx`, `pages/DashboardPage.jsx` (shared appearance), `pages/NotFoundPage.jsx`, `pages/PresentationWorkspacePage.jsx`, `layouts/AppLayout.jsx`, `layouts/AuthLayout.jsx` |
| Sample presentation | `assets/architecture.webp`, `components/ui/SampleDeck.jsx`, `components/ui/sampleDeck.css` |
| Homepage components, under `components/landing/` | `ProductHero.jsx`, `LandingOpener.jsx`, `ProductTour.jsx`, `Workflow.jsx`, `DeckGallery.jsx`, `Faq.jsx`, `Closing.jsx`, `LandingFooter.jsx`, `landingContent.js`; removed obsolete `DeckRelay.jsx` |
| Homepage styling and motion, same folder | `landing.css`, `landingMotion.css`, `opener.css`, `workflow.css`, `galleryMotion.css`, `deckRibbon.css`, `faq.css`, `footer.css`, `useDeckRibbon.js`, `deckRibbonRenderer.js`, `axonRenderer.js` |
| Sources and planning | `components/files/UploadDropzone.jsx`, `components/files/DocumentInspector.jsx`, `components/planning/PlanningForm.jsx` |
| Editor, under `components/presentation/` | `WorkspaceHeader.jsx`, `SlideCanvas.jsx`, `VersionHistoryDialog.jsx`, `workspace.css`, `design.css` |
| Browser regressions, under `client/test/` | `homepage.test.mjs`, `quality-fixes.test.mjs`, `stage-i-live.test.mjs` |
| Local evidence | `artifacts/monochrome/` (this report, PNGs, JSON measurements and test/build logs) |

**Approval point:** implementation and verification are complete. Phase 9 has not started. All changes remain local, uncommitted, unpushed and undeployed.
