# SlideForge · How It Works video

[Watch the enhanced video](../../client/src/components/landing/assets/alpine-recovery.mp4) · [Matching poster](../../client/src/components/landing/assets/alpine-recovery.webp) · [Play on the local homepage](http://localhost:5173/#how-it-works) · [Three concepts](concepts.png)

**Recommended: Alpenglow.** Its cool left edge and peach upper edge separate the white app from either page theme. The window stays fixed while the camera follows the action inside it. The edit uses close-ups for the uploaded files, worksheet, source references and export confirmation, then opens out to show how a title edit changes the slide.

## Visual review

| View | In-page playback | Before / after poster | Before / after video at 22.34 s | New poster in context |
| --- | --- | --- | --- | --- |
| Desktop · 1440 × 900 | [Light video](preview-desktop.mp4) | [Compare](before-after-1440.png) | [Compare](before-after-video-1440.png) | [Light](after-light-1440.png) · [Dark](after-dark-1440.png) |
| Tablet · 768 × 1024 | [Editor](light-768-step-3.webp) | [Compare](before-after-768.png) | [Compare](before-after-video-768.png) | [Light](after-light-768.png) · [Dark](after-dark-768.png) · [2×](retina-768.png) |
| Phone · 390 × 844 | [Dark video](preview-mobile.mp4) | [Compare](before-after-390.png) | [Compare](before-after-video-390.png) | [Light](after-light-390.png) · [Dark](after-dark-390.png) · [3×](retina-390.png) |

[Eight moments from the edit](frames.webp) · [Original and enhanced recordings at matching times](before-after-film.webp) · [Original MP4](original.mp4) · [Original poster](original.webp)

Within each chapter, individual actions were retimed. The chapter boundaries are unchanged. The desktop and phone previews are screen recordings of the local production page. The standalone MP4 is the highest-quality version.

### Wallpaper and window treatments

All three use the same original browser frame. The [comparison sheet](concepts.png) also shows the full editor and the unobstructed wallpaper.

| Concept | Composition | Wallpaper |
| --- | --- | --- |
| [01 · Alpenglow](concept-alpenglow.webp) | **In use.** A pearl title bar on overlapping blue, violet, pink and peach curves. The window occupies 88% of the width. | [2400 × 1350](wallpaper-alpenglow.webp) |
| [02 · Blue Hour](concept-blue-hour.webp) | An indigo project title bar and blue light around the edges. The smaller 86% window leaves more of the wallpaper visible. | [2400 × 1350](wallpaper-blue-hour.webp) |
| [03 · Apricot Silk](concept-silk.webp) | A compact bar over warm orange, pink and lavender folds. The 90% window gives the most room to the recording. | [2400 × 1350](wallpaper-silk.webp) |

The wallpaper is original, drawn locally from continuous color gradients and curved surfaces. The 1600 × 900 film uses a 1408 × 792 window with equal 6% margins on opposite sides, 24 px corners, a 44 px title bar, three colored window controls, a thin outline and soft shadows. The frame and wallpaper are baked into both assets. No extra wallpaper request or browser effect is required.

The source was the [Stage 3 Alpine recovery recording session](../homepage-stage-3/README.md#recording-and-powerpoint-evidence), captured at 2240 × 1428. The system pointer was absent from the capture. The new pointer follows the recorded actions using eased paths and a small press motion. Camera moves use fractional-pixel resampling; the four slide changes use brief dissolves. The poster is the lake slide at about 22.33 s, taken before video compression.

The uploads, spreadsheet, title edit and PowerPoint download are from SlideForge. As disclosed under the player, AI planning uses a prepared outline. The [original downloaded presentation](../homepage-stage-3/alpine-recovery.pptx) and [export inspection](../homepage-stage-3/export-check.json) are available for comparison.

## Synchronization

Both continuous-playback runs followed **1 → 2 → 3 → 4 → 1** without a seek or click by the tester. Times are the media clock when the step became current, measured by observing `aria-current`. Each chapter begins on a keyframe.

| Step | Target | Desktop | Phone | Desktop screenshots | Tablet screenshots | Phone screenshots |
| --- | ---: | ---: | ---: | --- | --- | --- |
| [Upload your files](http://localhost:5173/#story-upload) | 0.0 s | 0.0000 | 0.0000 | [Light](light-1440-step-1.webp) · [Dark](dark-1440-step-1.webp) | [Light](light-768-step-1.webp) · [Dark](dark-768-step-1.webp) | [Light](light-390-step-1.webp) · [Dark](dark-390-step-1.webp) |
| [AI analyzes your content](http://localhost:5173/#story-understand) | 6.4 s | 6.4060 | 6.4112 | [Light](light-1440-step-2.webp) · [Dark](dark-1440-step-2.webp) | [Light](light-768-step-2.webp) · [Dark](dark-768-step-2.webp) | [Light](light-390-step-2.webp) · [Dark](dark-390-step-2.webp) |
| [Make it yours](http://localhost:5173/#story-create) | 17.5 s | 17.5057 | 17.5108 | [Light](light-1440-step-3.webp) · [Dark](dark-1440-step-3.webp) | [Light](light-768-step-3.webp) · [Dark](dark-768-step-3.webp) | [Light](light-390-step-3.webp) · [Dark](dark-390-step-3.webp) |
| [Export and present](http://localhost:5173/#story-export) | 28.4 s | 28.4046 | 28.4097 | [Light](light-1440-step-4.webp) · [Dark](dark-1440-step-4.webp) | [Light](light-768-step-4.webp) · [Dark](dark-768-step-4.webp) | [Light](light-390-step-4.webp) · [Dark](dark-390-step-4.webp) |

The largest observed difference was **11.2 ms**, less than one 30 fps frame. Automatic changes kept the URL intact. At the 34.5 s loop the first step returned at 0.0000 s on desktop and 0.0009 s on phone. All 88 paused keyboard or touch selections landed at the intended step plus the player's existing 0.01 s offset. The screenshots show representative frames from inside each chapter.

## Delivery and playback

| Measurement | Original | Alpenglow |
| --- | ---: | ---: |
| MP4 | 2,946,462 bytes | 4,255,577 bytes |
| Dimensions | 1440 × 810 | 1600 × 900 |
| Average file bitrate | 683 kb/s | 987 kb/s |
| Duration, rate and frame count | 34.5 s · 30 fps · 1035 | 34.5 s · 30 fps · 1035 |
| WebP | 1280 × 720 · 93,422 bytes | 1440 × 810 · 92,320 bytes |
| Workflow media requests on initial hero visit | 0 | 0 |
| First presented frame from scroll, desktop / phone | 82.4 / 37.6 ms | 37.1 / 40.1 ms |
| Dropped frames through one loop and return, desktop / phone | 1 / 1 | 1 / 0 |

The new MP4 costs **1.31 MB more per full download** (+44.4%). The poster is 1,102 bytes smaller. [Media inspection](media.json) confirms a single H.264 High stream with BT.709 color, front-loaded MP4 metadata and keyframes at all four starts. FFmpeg decoded the complete file without errors. The video stays muted, inline and deferred; playback paused offscreen. The local server returned HTTP 206. There were no stalls during the body of the recording.

These are single-run local Chromium measurements, not network benchmarks. The runs include the loop back to the start. [Before desktop](playback-before-1440.json) · [After desktop](playback-after-1440.json) · [Before phone](playback-before-390.json) · [After phone](playback-after-390.json).

## Regression checks

- **[Pixel comparison](regression.json):** 12 light/dark pairs at 1440, 1280, 1024, 768, 390 and 320 px. Zero changed pixels outside the video rectangle from the top of the page through the end of Stage 4. This includes the navbar, hero, supported files, surrounding workflow UI and approved Features grid. Section and video geometry matched in every pair.
- **[Responsive and accessibility checks](audit.json):** 22 light/dark layouts at 320–1440 px including both sides of the 640 px breakpoint and a short desktop viewport. All four step states fit. No horizontal overflow, player/list collision or player-height change. The 40 scoped axe checks reported zero violations or incomplete rules. Six local Taste checks found no workflow issues. The prepared-outline caption and the link to “Present with confidence.” were checked at each size.
- **Color:** the video interiors at four timestamps in each of the desktop, tablet and phone layouts were pixel-identical between appearances. The comparison excludes the border and the themed playback button. On small screens, the worksheet and upload use close-ups; secondary labels are smallest during the editor overview.
- **[Production build](build.txt) and [homepage tests](tests.txt):** build succeeded, 21/21 tests passed. Coverage includes pausing, keyboard focus and selection, seeking, history, reduced motion, data saving, retry, source verification and the Stage 4 grid.
- **[Build comparison](bundle-diff.json):** of 79 assets, 65 were byte-identical. The 12 JavaScript files with new filenames were identical after substituting Vite’s changed asset names. The only two content changes in the app were `client/src/components/landing/assets/alpine-recovery.mp4` and `client/src/components/landing/assets/alpine-recovery.webp`. The other files here are local review evidence.

Mobile and tablet checks used Chromium touch emulation. Physical devices, Safari, Firefox and manual screen-reader testing were not verified. No commit, push or deployment. Stage 5 awaits visual approval.
