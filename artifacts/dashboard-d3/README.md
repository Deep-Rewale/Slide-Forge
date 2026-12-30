# D3 · Creation workflow review

For the updated beam, see the [Neon Beam refinement](animation-refinement/README.md). It includes a side-by-side recording with the interactive Lightswind demo and current normal and throttled uploads.

## Local preview

- [Dashboard and creation](http://127.0.0.1:4185/dashboard)
- [Sample project in Source Studio](http://127.0.0.1:4185/review)
- [Theme gallery](http://127.0.0.1:4185/dashboard/themes)

The preview runs the production build against an isolated SlideForge API, MongoDB database, file store, and mock AI provider. The fixture account and files are separate from your projects.

## Screen captures

| State | Review |
| --- | --- |
| Complete flow | [Video walkthrough](creation-workflow.mp4) |
| Before and after | [Source selection](before-and-after-source-selection.png) · [Presentation configuration](before-and-after-configuration.png) |
| Lightswind references | [Original pipeline](lightswind-original-pipeline.webp) · [Original progress beam](lightswind-original-beam.webp) · [Originals alongside SlideForge](lightswind-and-slideforge.png) |
| Selected files | [Desktop light](selected-desktop-light.png) · [Desktop dark](selected-desktop-dark.png) · [Phone light](selected-mobile-light.png) · [Phone dark](selected-mobile-dark.png) |
| Real upload | [Active light](upload-active-desktop-light.png) · [Active dark](upload-active-desktop-dark.png) · [Completed light](completed-desktop-light.png) · [Completed dark](completed-desktop-dark.png) |
| Recovery | [Invalid format](validation-desktop-light.png) · [Canceled transfer](upload-canceled.png) · [Partial success and file rejection](failure-and-partial-success.png) |
| Presentation brief | [Desktop light](configuration-desktop-light.png) · [Desktop dark](configuration-desktop-dark.png) · [Phone light](configuration-mobile-light.png) · [Phone dark](configuration-mobile-dark.png) |
| Themes | [Gallery](theme-selection-desktop-light.png) · [Expanded slide preview](theme-expanded-preview.png) · [Phone light](theme-selection-mobile-light.png) · [Phone dark](theme-selection-mobile-dark.png) |
| Source Studio | [Active uploader](source-studio-upload.png) · [Project brief](source-studio-configuration.png) |
| Planning handoff | [Dashboard presentation entry](planning-handoff.png) |

## Original components and integration

- The authenticated Lightswind Pro MCP answered catalog requests. Its catalog does not contain the two upload IDs; the exact original sources for [`animated-upload02`](https://lightswind.com/blocks/upload/animated-upload02) and [`animated-upload01`](https://lightswind.com/blocks/upload/animated-upload01) were retrieved through Lightswind’s authenticated CLI, as approved. The two official public preview images above show the original demos.
- SlideForge uses `animated-upload02`’s queued rows, rounded dropzone, row actions, and overall telemetry. `animated-upload01` provides the moving leading edge and completion cue; the fill uses the transform pattern from [Lightswind Progress](https://lightswind.com/components/progress). The [Lightswind Skeleton](https://lightswind.com/components/skeleton) already in the project covers project-file and brief loading.
- The vendor samples simulated transfer speed, percentages, and completion. The app sends one genuine multipart request per queued file and uses measured browser progress per request and a size-weighted batch meter. A success check appears only when SlideForge confirms storage. Processing status is separate and comes from the existing file API.
- The original blocks resolved through Framer Motion, Lucide, Lightswind’s button and style utilities. The implementation reuses SlideForge’s equivalent buttons, drop validation and color tokens with the already-installed Framer Motion and Lucide. It adds no runtime dependencies or video assets to the app.
- The workflow reuses D2.2’s theme cards, comparison, full-color assets and five-slide viewer. Dashboard and Source Studio share the brief and source-selection controls. [Pitch](https://21st.dev/ref/live-screen-pitch/866ad8531b2e1291), [Hairline Drop Zone](https://hairlineui.com/ui/drop-zone), and Astryx’s FileInput and ProgressBar were reviewed for grouping, status placement, and indeterminate feedback. 21st.dev’s free code allowance was exhausted; the visual comparisons and accessibility checks ran locally.

## Changed files

| Area | Files |
| --- | --- |
| Workflow | `client/src/components/dashboard/Creation.jsx`, `client/src/components/dashboard/creation.css`, `client/src/pages/ProjectPage.jsx`, `client/src/pages/sourceStudio.css` |
| Upload | `client/src/components/dashboard/lightswind/UploadPipeline.jsx`, `client/src/components/files/UploadDropzone.jsx`, `client/src/components/files/useUploadQueue.js`, `client/src/services/file.service.js` |
| Brief and theme chooser | `client/src/components/planning/PlanningForm.jsx`, `client/src/components/planning/SourceChoices.jsx`, `client/src/components/dashboard/Controls.jsx`, `client/src/components/dashboard/ThemePicker.jsx`, `client/src/components/dashboard/ThemeCards.jsx` |

## Browser and performance results

- Production build, homepage/dashboard/theme-gallery regressions (**33/33**), account UI regressions (**8/8**), and the Stage I planning/design/export suite passed. A concurrent regression run had one intermittent failure; the final independent run passed all 33.
- Chromium exercised all six entry points, the keyboard file picker, drag-and-drop, single- and multi-file transfers, size/count/type limits, queued file removal, cancellation/retry, and a server-rejected PDF alongside successful files. A dropped response after storage recovered the saved record without another application submission. The test also asserted one planning request after a rapid double click and confirmed the finished plan used the chosen theme and source IDs. A separate account could not access the fixture project's files.
- Device coverage: Chromium at 320, 390, 768, 1024, and 1440 px, plus Firefox and WebKit for saved-source selection, the keyboard picker, briefing, theme selection and system appearance. Chromium also checked reduced motion, and the normal-motion recording shows the full workflow.
- Axe reported zero violations in the selected-file, brief, and theme-gallery views on light and dark desktop and dark phone. The upload combinations flagged for manual contrast review measured at least 5.21:1 in light and 5.90:1 in dark. The local Hallmark CSS/JSX floor check reported no findings.
- The approved Dashboard sidebar, search/top bar, idle upload area, and the idle Source Studio columns matched their before captures at pixel level using the same fixture and viewport.
- In one instrumented local production run, the Dashboard source entry was ready after **512 ms**. With upload limited to 160 KB/s in Chromium, the first measured intermediate progress appeared after **241 ms**, and the progress track moved **0 px** between measured updates. These figures are local observations, not throughput benchmarks. The brief's production chunk is about **3 kB gzip**.

## Limits

- The running API reports 20 MiB per file, 10 files per selection, and 200 saved files per project. The accepted formats remain PDF, DOCX, XLSX, CSV, PPTX, TXT, PNG, JPG, JPEG and WEBP.
- Cancel stops the browser transfer while it is in flight; it cannot roll back data already accepted. Retry sends a fresh request, since the API has no byte-range resume. When the response is interrupted, SlideForge checks the saved source list before allowing another attempt and does not automatically re-send an uncertain file. The existing endpoint does not offer a server-side idempotency guarantee for transport-layer replay.
- The brief’s “Objective and instructions” control uses the existing objective field. Premium theme, purpose, density and composition controls continue to follow the server’s design capability flag. Draft values persist when moving between the two creation steps and into the gallery, within the open workflow.

D3 is awaiting visual approval before any D4 or D5 work.
