# D5.1 · Presentation export visual review

[Open the local review workspace](http://127.0.0.1:4200/review) · [Dashboard](http://127.0.0.1:4200/dashboard) · [Source Studio](http://127.0.0.1:4200/project)

The export workspace uses the Dashboard canvas, shared type, pill buttons, and appearance controls. The 16:9 saved slide is the main surface. Metadata, quality findings, and source evidence sit beside it in open sections. The breadcrumb identifies the page as **Presentation export** and links back to the outline.

## Comparisons and recordings

| Comparison | Light | Dark |
| --- | --- | --- |
| D5 → D5.1: review, rendering, and completion | [Before and after](before-after-light.webp) | [Before and after](before-after-dark.webp) |
| Approved Dashboard and Source Studio alongside D5.1 | [Design comparison](dashboard-sync-light.webp) | [Design comparison](dashboard-sync-dark.webp) |

- [Normal generation, slide navigation, and download](normal-generation.mp4) · [Slow generation and completion](slow-generation.mp4)
- [Editable test PowerPoint](regional-operations-review.pptx)
- [D5 baseline and original Lightswind sources](../dashboard-d5/README.md)

| State | Desktop | Phone and tablet |
| --- | --- | --- |
| Review | [Light](review-light.png) · [Dark](review-dark.png) | [390 px dark](review-phone-dark.png) |
| Generation | [Queued](queued-dark.png) · [Rendering](generating-dark.png) · [Reconnect](reconnect-dark.png) · [Failure](failed-light.png) | [390 px dark](generating-phone-dark.png) · [Reduced motion](generating-phone-reduced.png) |
| Ready | [Light](ready-light.png) · [Dark](ready-dark.png) · [Chart slide](preview-chart-light.png) | [320 px light](ready-small-phone-light.png) · [390 px dark](ready-phone-dark.png) · [After swipe](ready-phone-swipe-dark.png) · [820 px system](ready-tablet-system.png) |
| Transfer | [Receiving file](download-receiving-light.png) · [Download started](download-started-light.png) | |

## Motion and loading

The [Lightswind Pro Card Stack](https://lightswind.com/components/card-stack) keeps the saved slide in place while its backing sheets lift and fan during rendering. A small indeterminate stroke sits beside the server-based elapsed time. The sheets spring to rest after the server confirms the file, and the [Fluid Horizontal Progress Pro](https://lightswind.com/blocks/steps/step03) track reaches its final milestone. **Your presentation is ready.** appears with the checkmark and the [Download Button Pro](https://lightswind.com/components/download-button) action. The download fill still uses real response bytes; its checkmark marks browser handoff.

The D5 recording included an explicit reload and a route return. A hard reload starts without an in-memory record and can show the initial skeleton. Polling and reconnect keep the mounted workspace. Dashboard, Source Studio, and Outline can open export with the saved data they already have. Returning to an export in the same signed-in tab also keeps the last selected slide. Generate or Download waits for the server recheck. A different revision uses its own saved preview.

The approved Dashboard and Source Studio were the design references. Hairline UI’s [Split pane](https://hairlineui.com/ui/split-pane) and Astryx Layout/Carousel were consulted for pane structure and labelled slide navigation; the existing SlideForge controls were reused. 21st.dev pattern search was used for comparison; the Programa reference was unavailable on the free tier. Source and visual checks ran locally.

## Verification

- [Workflow, motion, layout, and axe results](verification.json) · [Workspace continuity](preview-continuity.json) · [Computed Dashboard styles](design-sync.json)
- [Chromium, Firefox, and WebKit](browser-engines.json) · [Recovery and outline regression](recovery-and-outline.json) · [Download transfer](download-transfer.json) · [Regression suites](regression.json)
- Production build passed. Homepage and Dashboard: **33/33**. Server Node suite: **240/240**. Client account, Quality, history, and Stages C, D, H, I, and J passed. The [regression report](regression.json) records the timeouts that passed on rerun.
- Tested keyboard focus and navigation, mobile tap/swipe in Chromium emulation, light/dark/system appearance, reduced motion, and preview geometry across review, rendering, and ready at 320, 390, 820, and 1380 px. No horizontal overflow or axe violations in the tested states and rule sets. [Dark slide theme in the light interface](saved-dark-theme-light-interface.png).
- The normal fixture reached ready in **1.37 seconds** after approval. The slowed job took **8.94 seconds** from queueing to the saved export. In a **1.17-second** animation sample, a backing sheet moved **16 px** while the foreground slide and its frame stayed in place. The browser reported no long tasks in that sample.
- The native six-slide PPTX was checked as an Open XML package with editable text and tables, one chart, and six speaker-note parts. The browser preview shows the saved plan and assets. Physical touch devices and PowerPoint desktop were outside this review.
- The preview and recordings use an isolated account and a sample deck. The normal recording uses the real queue and renderer without added wait; the slow recording uses an isolated queue hold and delayed file write. The clips start at the loaded export review. Failure and reconnect are injected test conditions. Planning uses mock AI in the regression fixture; PowerPoint generation uses the real renderer.

## Files changed for D5.1

- `client/src/components/export/`: `PresentationExport.jsx`, `ExportSlideStack.jsx`, `ExportQuality.jsx`, `PowerPointDownload.jsx`, `presentationExport.css`
- `client/src/components/export/exportPreview.js`, `client/src/pages/PresentationWorkspacePage.jsx`, `client/src/components/planning/PlanningReview.jsx`, `client/src/hooks/useGenerationJob.js`: reuse and recheck the last available export and slide in the signed-in tab.
- `client/src/components/dashboard/Library.jsx`, `client/src/components/planning/PresentationCard.jsx`, `client/src/App.jsx`, `client/src/components/routing/WorkspacePending.jsx`, `workspacePending.css`: open the export workspace with the preview data the origin already has.
- `client/test/stage-j-release.test.mjs`: browser regression for reopening the same slide with the download locked until recheck.

**D5.1 is ready for visual approval.**
