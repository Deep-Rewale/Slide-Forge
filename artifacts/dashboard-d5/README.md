# D5 · PowerPoint review, generation, and completion

[Local export workspace](http://127.0.0.1:4198/review) · [Outline](http://127.0.0.1:4198/outline) · [Dashboard](http://127.0.0.1:4198/dashboard)

The preview uses an isolated local account and a saved sample deck. **Generate PowerPoint** runs SlideForge’s actual queue, renderer, validation, and download route. The preview holds the file write briefly so the live export is easy to inspect. The normal-speed recording adds no wait. The planning regression uses **mock AI**; the export does not use AI.

## Review the experience

- [Normal generation and download](normal-workflow.mp4) · [Slow generation, refresh, and reconnect](slow-generation.mp4) · [Failure and retry](failure-and-retry.mp4)
- Before and after: [Light](before-after-light.webp) · [Dark](before-after-dark.webp)
- [Lightswind Pro originals beside the SlideForge adaptations](lightswind-originals-and-adaptations.webp)
- [Download the editable test PowerPoint](regional-operations-review.pptx)

| State | Light | Dark |
| --- | --- | --- |
| Final review | [Desktop](review-light.png) | [Desktop](review-dark.png) · [Phone](review-phone-dark.png) |
| Generation | [Desktop](generating-light.png) · [Phone, reduced motion](generating-phone-reduced.png) | [Queued](queued-dark.png) · [Rendering](generating-dark.png) · [Phone](generating-phone-dark.png) |
| Completion | [Desktop](ready-light.png) · [320 px phone](ready-small-phone-light.png) | [Desktop](ready-dark.png) · [390 px phone](ready-phone-dark.png) |
| Slide inspection | [Chart preview](preview-chart-light.png) · [Dark slide theme in light mode](saved-dark-theme-light-interface.png) | [Mid-swipe on phone](preview-swipe-phone-dark.png) |

[Tablet in system mode](ready-tablet-system.png) · [Network interruption](reconnect-dark.png) · [Export failure](failed-light.png) · [Receiving the file](download-receiving-light.png) · [Browser handoff](download-started-light.png)

The slide stack shows the saved presentation through SlideForge’s existing slide renderer. These previews show the saved plan and its assets in the selected theme; they are not images extracted from the `.pptx`. The downloaded file is the native, editable export.

## Server state → UI

| Signal | What the workspace shows |
| --- | --- |
| Saved plan; no current file | Review, with the saved name, actual slide count, theme, source evidence, and any current Quality findings. **Generate PowerPoint** is an explicit approval. |
| Generate request awaiting a response | **Starting export…** with a submission lock. A lost or ambiguous response triggers a read-only check for the existing job. It does not submit a second job. |
| `status: generating`, `state: queued` | **Export queued**. The generation milestone is current and the stack rests while the job waits for the renderer. |
| `status: generating`, `state: generating` | **Rendering PowerPoint**. The stack moves while on screen with a reachable status endpoint and motion enabled. Elapsed time comes from the server’s queue timestamp and survives refresh. In-flight jobs created before that field existed show time since opening status. |
| Status request interrupted | The last reported status remains visible, motion pauses, and **Check status** re-reads the same job. Polling also resumes when the tab becomes visible or the browser reconnects. |
| `state: failed` | The server message and **Retry generation**. The saved presentation remains available. |
| Generated and `hasFile: true` for the current revision | **PowerPoint ready**, a one-time check when generation finishes on screen, actual file size, and manual slide navigation. The page stays open. |
| Old revision or missing artifact | No ready state for a stale export. A guarded download that detects a changed or missing file refreshes the record and exposes the existing regenerate or retry path. |
| Download response | The button fills only when byte totals are available. **Download started** means the authenticated file was handed to the browser. |

There is no render percentage, number of completed slides, ETA, or cancellation in the existing export API. The only server addition is `queuedAt`, stored with the existing export job and returned by the existing presentation and status reads. Generation still depends on the existing revision checks, storage, and PPTX validation.

## Component sources and motion

| Original | D5 use |
| --- | --- |
| [Fluid Horizontal Progress Pro](https://lightswind.com/blocks/steps/step03) · [demo](https://lightswind.com/preview/step03) | Retained the advancing track, enlarged current node, and spring-in check. The track uses transforms and moves only between confirmed workflow milestones; the demo’s clickable step state is omitted. |
| [Card Stack Pro](https://lightswind.com/components/card-stack) | Retained depth scaling, top peeks, drag tilt, spring settling, and the throw. The 16:9 foreground renders saved slides. During rendering only the backing sheets move. Review and completion use manual arrows, keyboard, and swipe; offstage cards cannot receive focus or pointer input. |
| [Download Button Pro](https://lightswind.com/components/download-button) · [playground](https://lightswind.com/playground?c=download-button) | Retained the left-origin fill, character motion, and drawn check. The demo’s simulated progress and “Saved” label are replaced by actual HTTP byte progress and browser handoff. |
| [AI Loading State](https://lightswind.com/components/ai-loading-state) · [Progress](https://lightswind.com/components/progress) | Reused the tabular timer treatment and kept D4.1’s planning wave where it already belongs. Progress remains in the upload workflow; the export renderer supplies no fraction to display. |
| [Animated Notification](https://lightswind.com/products/animated-notification) · [Toast](https://lightswind.com/components/toast) | Inspected both originals. The success and error feedback stays on the export page, where it remains visible with the file actions. The report does not use demo messages, timed dismissal, or a second toast system. |
| [Top Loader](https://lightswind.com/components/top-loader) | Reused the D4.1 route loader and contextual skeletons for chunk and record loading. The focused header stays mounted when switching between outline and export. |

The connected MCP identified the entries but did not return the requested Pro sources. The authenticated Lightswind CLI retrieved the three originals in a temporary reference project. Supporting source was inspected there and in the existing D4 Lightswind reference project. The interface uses the approved Dashboard and Source Studio as the visual authority. [Hairline Steps](https://hairlineui.com/ui/steps), Astryx Stepper and Carousel, and [Rive’s preview/action layout](https://21st.dev/ref/live-screen-rive/0ff195caeb6abc16) were compared for placement and interaction. No app code or authenticated captures were sent to design services.

## Verification

- [Workflow, timings, and responsive results](verification.json) · [Engine smoke tests](browser-engines.json) · [Recovery and outline checks](recovery-and-outline.json) · [Measured download progress](download-transfer.json)
- Chromium, Firefox, and WebKit generated and downloaded the editable file and passed keyboard navigation. Each download was checked as an Open XML package: 6 slides, editable text and tables, 1 native chart, and 6 speaker-note parts. PowerPoint desktop was not used for visual comparison.
- At 320, 390, 820, and 1380 px, the completion view had no horizontal overflow and axe reported no violations in the tested rulesets. Touch taps and a swipe were verified in Chromium mobile emulation. Reduced motion kept the stack still. System mode followed the emulated OS setting while slide colors stayed independent of interface appearance.
- The normal run reached ready in **2.38 s**; the intentionally slowed server run took **9.61 s** from receipt to the saved export. The rendering sample showed 44 frames in about 0.7 s, with no reported long tasks or movement of the stack bounds. These are local fixture observations.
- Production build passed. Homepage and Dashboard: **33/33**. Server: **227/227**, with local OAuth disabled for the test process. Client account, quality, version history, and Stage C, D, H, I and J browser suites passed. Hallmark’s source check found no issues. Its optional render tier lacked `puppeteer-core`; local visual verification used Playwright and the in-app browser.
- Fixture delays and storage failures affected the isolated server only. The browser tests interrupted local requests; after a lost approval response the workspace found the existing job without starting another.

## Changed files

| Area | Paths |
| --- | --- |
| Export workspace | `client/src/components/export/PresentationExport.jsx`, `ExportMilestones.jsx`, `ExportSlideStack.jsx`, `ExportThemeNames.jsx`, `ExportQuality.jsx`, `PowerPointDownload.jsx`, `presentationExport.css` |
| Export job and elapsed time | `client/src/hooks/useGenerationJob.js`, `useVisible.js`, `client/src/services/presentation.service.js`, `server/src/services/presentationService.js` |
| Navigation and shared preview | `client/src/pages/PresentationWorkspacePage.jsx`, `PresentationEditor.jsx`, `client/src/components/routing/PageScroll.jsx`, `client/src/components/dashboard/Library.jsx`, `SlideCover.jsx` |
| Outline and Source Studio entry points | `client/src/components/planning/PlanningReview.jsx`, `PlanOutline.jsx`, `PresentationCard.jsx`, `ReviewSources.jsx`, `ProcessingVisuals.jsx`, `processing.css` |

The existing editor export shortcut and Quality tools retain their behavior. The focused review workspace links directly to those tools. D4.1’s outline now announces when it is ready, keeps its header, and reserves action space before a reorder so slide cards do not jump when **Save order** becomes available.

**D5 is awaiting visual approval.** The editor redesign has not started.
