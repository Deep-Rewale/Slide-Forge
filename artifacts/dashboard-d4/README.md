# D4 · Source extraction, planning, and outline review

[Dashboard preview](http://127.0.0.1:4194/dashboard) · [Source Studio preview](http://127.0.0.1:4194/review) · [Example outline](http://127.0.0.1:4194/outline)

The local preview uses an isolated account, real SlideForge API and database, and the **mock AI provider**. It adds time inside the test fixture only, so there is time to see both animations. Upload supported documents in Dashboard or Source Studio, enter the brief while extraction runs, then select **Plan presentation** once the chosen sources are ready. To skip extraction in the preview, choose the already processed `revenue.csv` in the sample project.

## Recordings and screenshots

- [Processing to outline, review, and edit](processing-to-outline.mp4) · [Normal speed with a fresh PDF](normal-speed-new-source.mp4) · [Normal speed with a processed source](normal-speed.mp4) · [Slow workflow in dark mode](slow-processing-dark.mp4)
- [Tech Stack Convergence animation](document-convergence.mp4) · [AI Planning animation](ai-planning.mp4) · [Side-by-side Lightswind comparisons](lightswind-comparison.mp4)
- [Extraction in light](extraction-light.png) and [dark](extraction-dark.png) · [Planning in light](planning-light.png) and [dark](planning-dark.png)
- [Outline in light](outline-light.png) and [dark](outline-dark.png) · [Mobile outline](outline-mobile.png) · [Tablet outline](outline-tablet.png) · [Mobile planning with reduced motion](planning-mobile-reduced.png)
- [Extraction failure](extraction-failure.png) and [recovery](extraction-recovered.png) · [Planning failure](planning-failure.png) and [recovery](planning-recovered.png) · [Network interruption](planning-reconnect.png)

## Actual backend states

| Production signal | D4 feedback |
| --- | --- |
| File `uploaded` | Queued for extraction; dashed connection without moving light. |
| File `processing` | Extracting; paired light pulses travel toward the SlideForge hub. Curves are limited to four on large batches, while the source list keeps every filename and status. |
| File `processed` | Extracted with a check. Counts are derived from the actual file records. Previously extracted files can be used immediately. |
| File `failed` | Error and server message; retry uses the existing reprocess endpoint. A retry updates the same file; already extracted files are retained. |
| Plan POST awaiting a response | Brief remains in place with its existing submission guard. If a response is interrupted, the user can check for a matching existing presentation without automatically starting another job. |
| Presentation `analyzing` | One indeterminate wave, with elapsed time based on the saved record. The public API does not distinguish queued planning from worker activity, analysis, or plan synthesis. |
| Status fetch unavailable | Stop the active visual and make the interruption explicit. Recheck the existing job or let read-only polling reconnect. |
| Backend `failed` / exhausted worker / provider error | Stop animating and show the server error. Retry uses the saved brief and sources; version history can recover an earlier plan when available. |
| Presentation `planned` with a saved plan | Render the complete outline immediately. Source links open the existing Source Studio evidence inspector. **Preview & Edit** opens the existing editor for ordering and saving. The existing **Generate PowerPoint** action remains in Source Studio presentation details. |

The extraction worker publishes normalized content and citations before marking a file processed. Planning reads only successfully processed files. Its worker analyzes the source digest, creates and validates the plan and citations, then saves the complete result. Neither job exposes percentages, partial results, or cancellation. Long waits are described as such; a slow status does not get relabeled as a failure by the frontend.

## Lightswind decisions

The connected Lightswind MCP resolved the free component entries and premium block metadata but did not return complete source for the exact shortlist. All ten originals were retrieved through the official authenticated CLI in a temporary project and inspected with their public demos. No purchases or new application dependencies.

| Original | Decision |
| --- | --- |
| [Tech Stack Convergence Pro](https://lightswind.com/components/tech-stack-convergence) | Selected. Preserves the original Bézier feed, twin staggered gradient signals, round document nodes, and machined circular hub. It already matches the idea of several sources feeding one destination and does not require WebGL. Colors and the hub mark use SlideForge’s identity. |
| [Knowledge Convergence](https://lightswind.com/components/knowledge-convergence) | Its cards, particles, and text destination compete with the actual file-status register. The Tech Stack shape leaves more room for the source labels and fits smaller screens with fewer paths. |
| [Neural Engine Pipeline Pro](https://lightswind.com/blocks/ai/aiworkflow01) | Structural reference for leading with current work and placing statuses next to their subjects. Its sample latency and five simulated stages were omitted. |
| [AI Fluid Blob Pro](https://lightswind.com/components/ai-fluid-blob) | Reviewed; the audio-oriented shader and continuous WebGL draw would be a second visual competing with Convergence. The retained hub is SVG/CSS and renders without WebGL. |
| [AI Loading State](https://lightswind.com/components/ai-loading-state) | Uses the original QuantumWave’s staggered rise/fall and tabular timer pattern. The authenticated CLI source and public demo expose compact spinner/wave variants; the large pixel grid shown here is a SlideForge adaptation of the separately documented grid/wavefront treatment, not an unmodified vendor preset. |
| [Shiny Text](https://lightswind.com/components/shiny-text) | Used as a restrained moving highlight on the active planning message. |
| [Progress](https://lightswind.com/components/progress) / [Skeleton](https://lightswind.com/components/skeleton) | Retained in the real upload and loading surfaces where appropriate. Extraction and AI do not gain an artificial progress bar. |
| [Beam Flow Pro](https://lightswind.com/components/beam-flow) / [ETL Processor Pro](https://lightswind.com/blocks/pipeline-visualizers/pipeline07) | Reviewed, omitted. The hero shader would add a second effect; ETL’s simulated extract, transform, load stages and metrics do not correspond to public job states. |

The approved Dashboard and Source Studio supplied the design system. [Zeplin’s evidence inspector](https://21st.dev/ref/live-screen-zeplin/8d59b916b52f1504), Hairline’s Job Queue and Sortable List, and Astryx’s List and ProgressBar were consulted for status and evidence placement and semantics. Review used local browser capture and Hallmark, Taste, and Unslop checks. No authenticated captures or repository code were sent to a design service.

## Changed files

- Processing and review: `client/src/components/planning/ProcessingVisuals.jsx`, `PlanningReview.jsx`, `PlanOutline.jsx`, `PresentationCard.jsx`, and `processing.css`.
- Workflow and recovery: `client/src/components/planning/PlanningForm.jsx`, `client/src/components/dashboard/Creation.jsx`, `client/src/components/dashboard/Library.jsx`, `client/src/pages/DashboardPage.jsx`, `ProjectPage.jsx`, `PresentationWorkspacePage.jsx`, and `client/src/services/file.service.js` and `presentation.service.js`.
- Verification: `client/test/stage-j-release.test.mjs` uses the approved D3 explicit Start upload action and asserts one successful upload response for each file.

No schema, route contract, provider, editor, or presentation-rendering changes. The review links reuse the existing protected routes. New motion uses the original SVG gradient mechanism for the feeds and Framer Motion for the grouped wave and outline. Reduced motion keeps the static diagram and full status text; invisible tabs and offscreen visuals stop active loops.

## Verification and limitations

- Isolated Chromium coverage: single already-extracted CSV and a new multi-file PDF/DOCX/TXT set; ready and failed extraction; retry on the same source; planning, reconnect, refresh, and a second-account ownership denial; evidence navigation; save an outline edit in the existing editor; and PowerPoint approval through Source Studio. Confirmed one planning POST, one retry POST per recovery action, and no status polling after the outline became available.
- Tested the reduced-motion planning fallback at 390 px and checked outline width at 390 px and 820 px. The desktop captures cover both appearance modes. The system-mode check followed a browser appearance change on the open outline. No WebGL is needed to render either visual.
- [Local performance observations](test-metrics.json): the mock provider returned a usable outline in **0.98 s** on the normal run with a pre-extracted source. In the [fresh PDF run](normal-new-source.json), the source was ready to inspect **1.45 s** after starting upload and the outline appeared **1.21 s** after submitting the brief. This run also saved a slide reorder through the existing editor and verified the order in the reopened outline.
- The measured slow-run samples contained 52–53 animation frames over about 0.86 s each, zero reported long tasks, and 0 px movement of the stage bounds. D4’s two visuals, outline, review controller, and CSS total about **9.6 kB gzip** in their dedicated chunks; they reuse existing dependencies. These are local Chromium observations, not provider throughput or device benchmarks.
- Production build, homepage/dashboard regressions (**33/33**), offline account, quality, history, design, and Stage J browser suites passed. The server suite passed **227/227** with local OAuth disabled in the test process. The Stage J harness was updated to drive the already-approved D3 explicit upload action.
- Axe found zero violations on the completed outline at desktop light, desktop dark, and mobile dark sizes. The local Hallmark floor check had no findings.
- No live AI or remote preview credentials were used. This verifies the UI and backend synchronization with real extraction and the mock provider, not latency or output quality from a live provider. A disconnected create request cannot be recovered by a server-issued idempotency key because the current endpoint does not provide one; the brief offers a read-only matching check and never automatically resubmits.

D4 is awaiting visual approval. D5 has not started.
