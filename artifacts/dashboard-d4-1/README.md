# D4.1 · Presentation planning and outline review

[Local Dashboard](http://127.0.0.1:4196/dashboard) · [Source Studio](http://127.0.0.1:4196/review) · [Example outline](http://127.0.0.1:4196/outline)

The local preview uses an isolated account, SlideForge’s API and database, real document extraction, and the **mock AI provider**. The preview adds fixture delays to make the two processing animations easy to inspect. The normal-speed recording uses a fresh PDF with no added fixture delay.

## Recordings

- [Normal speed: PDF upload through outline](normal-workflow.mp4)
- [Slow workflow: light mode, outline editing, and PowerPoint approval](slow-workflow-light.mp4) · [Dark mode, including reconnection](slow-workflow-dark.mp4)
- [Navigation: outline → editor → outline → Source Studio → Dashboard](navigation-transitions.mp4)

## Design comparisons

| Review | Light | Dark |
| --- | --- | --- |
| Dashboard, Source Studio, AI Planning, and Outline together | [Light](workspace-comparison-light.webp) | [Dark](workspace-comparison-dark.webp) |
| AI Planning, D4 → D4.1 | [Light](planning-before-after-light.webp) | [Dark](planning-before-after-dark.webp) |
| Outline, D4 → D4.1 | [Light](outline-before-after-light.webp) | [Dark](outline-before-after-dark.webp) |
| Configuration on desktop | [Light](configuration-light.png) | [Dark](configuration-dark.png) |
| Configuration on phone | [Light](configuration-mobile-light.png) · [Scrolled](configuration-mobile-light-scrolled.png) | [Dark](configuration-mobile-dark.png) · [Scrolled](configuration-mobile-dark-scrolled.png) |
| Outline on phone | [Light](outline-mobile-light.png) | [Dark](outline-mobile-dark.png) |
| Reduced-motion planning on phone | [Light](planning-mobile-light-reduced.png) | [Dark](planning-mobile-dark-reduced.png) |

[Tablet configuration](configuration-tablet-light.png) · [Tablet outline](outline-tablet.png) · [Mobile Source Evidence](outline-mobile-evidence.png) · [Loading skeleton](navigation-loading.png)

[Extraction failure](extraction-failure.png) and [recovery](extraction-recovered.png) · [Planning failure](planning-failure.png) and [recovery](planning-recovered.png) · [Reconnect](planning-reconnect.png)

## What changed

- **Configuration:** The convergence diagram occupies one compact band. The source selector shows file names and states; only failed files get extra rows for diagnostics and retry. The brief scrolls in one area, with the dialog header and action row kept in view. The existing theme picker returns keyboard focus to its trigger.
- **Planning:** The saved presentation title, pixel wave, current status, elapsed time, and expandable source summary share a centered layout. The wave runs only for an active, visible job with a reachable status endpoint. The backend still controls when the complete outline appears.
- **Outline:** Numbered layout cards offer pointer and keyboard reordering with an explicit **Save order** action. A per-slide **Edit** link opens that slide in the existing editor. Citation chips show the real file and page, row, paragraph, or line label and open the existing Source Studio inspector. Source Evidence sticks beside the list on desktop and stacks below it on mobile. **Review & generate PowerPoint** opens the existing approval screen.
- **Navigation:** Root Suspense previously replaced the whole route during a cold chunk load. The protected routes now use contextual skeletons plus a top stroke for real chunk and record waits. Dashboard and Source Studio share the mounted account layout. Planning and Outline share a focused header without the sidebar; the editor still opens in its own workspace and re-reads the saved deck when switching views.
- **Cover title:** The Dashboard card name comes from presentation metadata. Its rendered cover comes from `plan.slides[0]`, with the cover keyed to the plan version. The [tested rename](dashboard-cover-title.png) changed the card name while leaving slide one’s text intact. Outline reorder preserves a metadata-only rename.

The approved Dashboard and Source Studio supplied the typography, surface levels, buttons, navigation, and appearance modes. [Hairline UI’s Sortable List](https://hairlineui.com/ui/sortable-list) informed the visible grip and reorder feedback; Astryx List and Skeleton informed semantic grouping. [21st.dev’s Sortable List](https://21st.dev/@tinkerers-labs/components/mischief-sortable-list) was evaluated from the free preview. The [Lightswind Top Loader](https://lightswind.com/components/top-loader) source was retrieved through the official CLI; the fixed, translated stroke was adapted to show activity without a spinner, numerical progress, or trickle. [Lightswind Skeleton](https://lightswind.com/components/skeleton) was reused, and the [D4 component notes](../dashboard-d4/README.md#lightswind-decisions) document the retained extraction and planning animations.

## Verification

- Chromium exercised fresh and previously extracted files, slow extraction, plan completion, refresh, parser and planner retries, an interrupted status request, ownership checks, evidence links, outline reorder by keyboard and pointer, the unsaved-order prompt, slide-specific editing, and native PowerPoint generation. A concurrent plan edit blocked a stale reorder; discarding the draft loaded the current server order. The navigation run observed the top loader and no generic `Loading page…` fallback on the tested workspace paths.
- The [responsive verification](layout-verification.json) checks at 320, 390, and 820 px: no horizontal overflow, header and footer positions unchanged during brief scrolling, no nested source-list scrollbar, focus restored after closing the theme gallery, and a still planning grid with reduced motion. [Desktop outline accessibility](outline-desktop-accessibility.json) and the responsive checks report no axe violations in the tested rulesets.
- In the [fresh PDF run](normal-new-source.json), the source was ready after **1.44 s** and the outline appeared **1.19 s** after brief submission. In the [slowed runs](test-metrics.json), each sampled animation drew 52 frames in about 0.85 s, with no reported long tasks or stage movement. These are local Chromium measurements with a mock provider, not production AI benchmarks.
- The production build, homepage and Dashboard suite (**33/33** on the isolated rerun), server tests (**227/227**, local OAuth disabled for the test process), and client account, quality, history, design, and Stage J suites passed. The homepage wheel test timed out once while other browser suites were running. Hallmark’s local check and `git diff --check` were clean.

## Changed application files

| Area | Paths |
| --- | --- |
| Routing and loading | `client/src/App.jsx`, `client/src/components/routing/ProtectedRoute.jsx`, `WorkspacePending.jsx`, `workspacePending.css`, `client/src/pages/PresentationWorkspacePage.jsx`, `PresentationEditor.jsx` |
| Workspace and brief | `client/src/components/dashboard/Controls.jsx`, `Creation.jsx`, `creation.css`, `dashboard.css`, `client/src/components/planning/PlanningForm.jsx`, `client/src/pages/DashboardPage.jsx`, `ProjectPage.jsx`, `client/src/index.css` |
| Planning and outline | `client/src/components/planning/PlanningFrame.jsx`, `PlanningReview.jsx`, `PlanOutline.jsx`, `ProcessingVisuals.jsx`, `processing.css` |

Manual inspection and browser automation were local. Repository code and authenticated screenshots were kept out of remote design checks. Live AI and non-Chromium browser engines were not tested.

**D4.1 is awaiting explicit visual approval. D5 has not started.**
