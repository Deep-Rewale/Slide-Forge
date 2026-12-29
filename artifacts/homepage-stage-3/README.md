# SlideForge · Stage 3: How It Works

[Open the local section](http://localhost:5173/#how-it-works) · [Watch the section in use](interactions.mp4) · [Watch the embedded recording](../../client/src/components/landing/assets/alpine-recovery.mp4) · [Compare with GooseUI](comparison.png) · [Open the exported PowerPoint](alpine-recovery.pptx)

**Ready for visual approval.** The section follows one *Alpine recovery* project from four uploaded files to a five-slide, editable PowerPoint. The heading is “From files to presentations.” The four chapters share a single video and timeline.

**AI planning is simulated, as approved.** No live AI credentials were configured. The recording uses SlideForge’s test provider and a prepared, source-backed outline and slide designs. The page discloses this beneath the player. The browser ran the real upload, file processing, spreadsheet inspection, theme selection, title edit, export and download.

## Screenshots

These are captures of the running production build. Each row shows the same point in the recording across both appearances and viewport sizes. The chapter links open the start of that step on the local site.

| Chapter | Desktop · 1440 × 900 | Phone · 390 × 844 |
| --- | --- | --- |
| [01 · Upload your files](http://localhost:5173/#story-upload) · 0:00 | [Light](light-1440-step-1.png) · [Dark](dark-1440-step-1.png) | [Light](light-390-step-1.png) · [Dark](dark-390-step-1.png) |
| [02 · AI analyzes your content](http://localhost:5173/#story-understand) · 0:06.4 | [Light](light-1440-step-2.png) · [Dark](dark-1440-step-2.png) | [Light](light-390-step-2.png) · [Dark](dark-390-step-2.png) |
| [03 · Make it yours](http://localhost:5173/#story-create) · 0:17.5 | [Light](light-1440-step-3.png) · [Dark](dark-1440-step-3.png) | [Light](light-390-step-3.png) · [Dark](dark-390-step-3.png) |
| [04 · Export and present](http://localhost:5173/#story-export) · 0:28.4 | [Light](light-1440-step-4.png) · [Dark](dark-1440-step-4.png) | [Light](light-390-step-4.png) · [Dark](dark-390-step-4.png) |

| Additional views | Captures |
| --- | --- |
| 1280 × 800 laptop | [Light](light-1280.png) · [Dark](dark-1280.png) · [Keyboard focus on step 3 while step 2 is selected](focus-1280.png) |
| 768 × 1024 tablet | [Light](light-768.png) · [Dark](dark-768.png) |
| 320 × 780 narrow phone | [Light](light-320.png) · [Dark](dark-320.png) · [Unavailable video and retry](fallback-320.png) |
| Reduced motion, before playing | [Desktop](poster-1440.png) · [Phone](poster-390.png) |
| Surrounding sections | [Desktop](context-1440.png) · [Phone](context-390.png) · [Previous How It Works](before.png) |

## Comparison and behavior

[GooseUI original](goose-original.png) and [SlideForge implementation](implementation.png) were captured at the same 736 px component width. Both screenshots measure **736 × 224 px**. The [stacked comparison](comparison.png) shows the original video-left arrangement, 1.25:1 columns, 24 px gap, circular play button, numbered rows and expanding description. The active button has a 64 px interior and each other button 44 px. At 1440 px, the available width grows to 1248 px: the bordered 16:9 video is 680 px wide and the list is 544 px. Below 640 px the video sits above the steps.

SlideForge supplies the content, Bricolage Grotesque heading, Geist interface, light/dark tokens, shallow media shadow, disclosure and source-verification link. The video retains the presentation’s own typography and full color. The measured photo regions were pixel-identical across light and dark on desktop and phone.

- Click or tap a step to seek. Manual selections update the fragment, so Back and Forward recover the selected chapter. Automatic changes follow playback without adding history entries. The legacy `#story-edit` points to the former fourth step; `#story-refine` and `#source-verification` still lead to the Review feature.
- Tab reaches the player and step buttons. Arrows, Home and End move focus; Enter or Space selects. A paused video stays paused on selection. The active row has `aria-current="step"` and a thin progress line.
- [Interaction recording](interactions.mp4) · [Timed actions](interaction-log.json): pause around 0:04, select analysis while paused, resume, watch editing become active around 0:17, select export by keyboard around 0:23, seek back while playing, then switch to dark mode and pause. This is a separate Chromium screen capture, 1280 × 800, 34.47 s, 1,374,021 bytes.

## Recording and PowerPoint evidence

The recording came from one isolated local SlideForge session, captured at 2240 × 1428. Waiting time was trimmed and the browser view cropped to show the controls and data. The PDF and workbook contain illustrative field-study data. The photos are the existing [grasslands](https://images.unsplash.com/photo-1501854140801-50d01698950b) and [alpine lake](https://images.unsplash.com/photo-1501785888041-af3ef285b470) assets, uploaded as captioned JPEGs and cropped in the deck. [Unsplash license](https://unsplash.com/license).

1. The project receives `Field report.pdf`, `Restored area.xlsx`, `Valley grasslands.jpg` and `Alpine lake.jpg`. [Processed files](frame-files.jpg)
2. The inspector shows [the extracted worksheet](frame-table.jpg). The user selects **Research Folio** and requests five slides. The [planning state](frame-planning.jpg) runs against the test provider. The isolated fixture saves the prepared plan through the existing presentation update API before the [outline and source references](light-1440-step-2.png) appear.
3. The editor updates the cover to [“Alpine recovery in focus”](frame-edit.jpg) and displays the photographs and [chart](frame-chart.jpg).
4. The browser shows [download confirmation](frame-download.jpg) and saves [alpine-recovery.pptx](alpine-recovery.pptx), 631,008 bytes. [Package inspection](export-check.json) confirms five slides, editable title text, two embedded JPEGs, a native line chart and its Excel workbook. The workbook contains 48, 72, 110, 156 and 216 hectares for 2021–2025, matching the source worksheet.

## Performance and verification

| Check | Result |
| --- | --- |
| [MP4](../../client/src/components/landing/assets/alpine-recovery.mp4) and [poster](../../client/src/components/landing/assets/alpine-recovery.webp) | 2,946,462 bytes, 34.5 s, 1440 × 810, H.264, 30 fps, 680 kb/s, no audio. Fast-start metadata precedes the video data; all four chapter starts have keyframes. WebP poster: 1280 × 720, 93,422 bytes. |
| Loading and playback | Normal desktop and phone visits at the hero requested neither asset. The poster attaches on intersection; `preload="none"` defers the MP4. With motion allowed, muted inline playback starts at 25% visibility, pauses offscreen and respects manual pause on return. Reduced motion and data saving keep the player paused until requested. The steps stay usable after a failed request; a touch retry at 320 px resumed at the selected export chapter. |
| [Browser measurements](browser-audit.json) | Chromium 159, **24 layouts**: 320, 375, 390, 430, 639, 640, 768, 800, 1024, 1280 and 1440 px, plus 1440 × 620, in both modes. No recorded runtime errors, horizontal overflow or media/list collisions. Across all four settled chapter states the section height and video position varied by **0 px**. Media height also stayed fixed during loading. |
| Synchronization | Timed checks crossed each chapter boundary and the loop on desktop and phone. Each active step was observed within 0.05 s of its boundary. The sums of observed non-input layout shifts during the playback exercise were 0.00012 desktop and 0.00098 phone. These are local measurements, not field scores. |
| Accessibility | **36 scoped axe scans** across layouts, modes and chapter states: **0 violations, 0 incomplete**. Tested keyboard navigation, focus visibility, pause, seeking, touch, reduced motion, simulated data saving and media failure/retry. |
| [Homepage regressions](tests.txt) | **20/20 passed** against a production build. Includes anchors and history, guest and signed-in routing, preview categories, mobile navigation, feature tabs, gallery, FAQ, appearance and motion. Initial unique homepage JS + CSS: **173.82 kB gzip**. |
| [Approved first view](hero-comparison.json) | **0 changed pixels** against Stage 1 from page top to the supported-files boundary: 1440 × 814 and 390 × 829, in light and dark. |
| Build | From `client/`, `npm exec -- tsc --noEmit` and `npm run build` passed. The landing route chunk was 18.35 kB JS and 7.59 kB CSS gzip, excluding shared chunks. Reproduce the browser suite with `npm run test:homepage`. |

**Limits:** Mobile results are Chromium touch emulation. Physical phones, Safari, Firefox, manual screen-reader use and opening the file in desktop PowerPoint were not verified. The export check inspected the actual downloaded file and embedded workbook. The standalone authentication suite was not rerun; the [Stage 1 report](../homepage-stage-1/README.md#verification) records its pre-existing project account locator mismatch.

## Implementation and references

Stage 3 paths relative to the repository root:

| Files | Purpose |
| --- | --- |
| `client/src/components/ui/gooseui-video-synced-steps.tsx`, `gooseui-LICENSE.txt` | Supplied GooseUI TSX foundation, MIT attribution, synchronization, accessibility, visibility, preferences and retry handling. |
| `client/src/components/ui/demo.tsx`, `client/src/lib/utils.ts` | `VideoSyncedStepsDemo` with local assets and the small `cn` class helper. The navbar still uses the existing `Demo` export. |
| `client/src/components/landing/Workflow.jsx`, `workflow.css`, `landingContent.js` | Heading, introduction, four chapters, scoped spacing, fragment/history navigation, disclosure and source link. |
| `client/src/components/landing/assets/alpine-recovery.mp4`, `alpine-recovery.webp` | Compressed recording and poster. |
| `client/test/homepage.test.mjs` | Browser regressions for chapter selection, playback, visibility, loading, history, motion and media failure. |
| `artifacts/homepage-stage-3/` | Local review evidence and exported example. |

The existing Vite/TypeScript alias resolves `@/components/ui` to `client/src/components/ui`. The component uses React 19, Tailwind CSS 4 and the project’s existing global tokens. No additional dependencies were required. Run `npm run dev` from `client/` to start the local client.

- **21st.dev:** [Video Synced Steps by GooseUI](https://21st.dev/@goosen-x/components/gooseui-video-synced-steps), [original demo](https://cdn.21st.dev/larsen66/gooseui-video-synced-steps/default/bundle.1796915398113-8030d7a6-faa0-48b9-9bc1-0727d6d027c7.html), [public source](https://raw.githubusercontent.com/goosen-x/gooseui/main/registry/gooseui/ui/video-synced-steps.tsx) and [MIT license](../../client/src/components/ui/gooseui-LICENSE.txt). The free registry source quota was exhausted. The supplied TSX and public source were available. A generic control-pattern check returned no findings.
- **Hairline UI and Astryx:** [Video player](https://hairlineui.com/ui/video-player) controls, accessible labels, progress and responsive layout guidance informed the control-state and keyboard review.
- **MotionSites and media tools:** The design library was a secondary reference. Image and video generation were evaluated for fit; the footage and poster come from the actual local browser session. Chromium, Playwright, FFmpeg and Sharp handled capture, encoding and inspection.
- **Browse:** Verified the running page’s controls, selected chapter, paused seek at 17.51 s and `#story-create` fragment. Local Playwright supplied responsive measurements and screenshots.
- **Hallmark, Taste and Unslop:** Reviewed the section against the dashboard, the original demo and its neighboring sections. The review corrected anchor clearance, a 20 px wrap at the 640 px breakpoint, the poster crop and the narrow-screen retry layout. Hallmark rendered five views with no hard failures; it flagged the original translucent playback button, the lack of a disabled state on always-available buttons, and existing small controls and showcase labels elsewhere. Taste reported no workflow findings.

All review material is local. No paid resources, commit, push or deployment. **Awaiting visual approval for How It Works only.**
