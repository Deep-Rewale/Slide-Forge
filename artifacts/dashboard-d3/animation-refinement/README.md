# D3 · Neon Beam refinement

[Try the live Dashboard](http://127.0.0.1:4185/dashboard) or [open the sample project in Source Studio](http://127.0.0.1:4185/review).

In **New presentation → Sources** or the **Source Studio upload queue**, the beam appears under the file that is transferring. The batch bar above the file rows still shows overall transfer progress.

## Recordings

- [Original Lightswind demo vs. SlideForge — dark and light](original-vs-slideforge.mp4)
- [Normal local uploads — light and dark](normal-uploads.mp4)
- [Browser-throttled uploads — light and dark](throttled-uploads.mp4)
- Active-beam stills: [light](beam-active-light.png) · [dark](beam-active-dark.png)

The original footage comes from Lightswind’s public interactive [`animated-upload01` preview](https://lightswind.com/preview/animated-upload01?theme=dark), reviewed alongside the genuine CLI source. Its displayed telemetry comes from the vendor’s simulation. The SlideForge recordings use actual multipart uploads to the isolated local API. Light appears first in each clip; dark starts at about **0:10** in the comparison and throttled clips and **0:04** in the normal clip. Both sides play at their recorded speeds; the comparison holds the vendor’s completed state while SlideForge finishes.

## What changed

The original source animates each incoming card with a fade, scale and rise, then uses an 8 px rail with visible overflow, a luminous fill, a 12 px leading light, and a green finish. The first SlideForge pass kept the multi-file row entrance but reduced the light to a static highlight clipped inside a 4 px track. Removing the leading light and halo made it look like a standard progress bar even at slow speed.

- [`UploadPipeline.jsx`](../../../client/src/components/dashboard/lightswind/UploadPipeline.jsx) now renders a separate beam in each file row. Its fill and leading light share a measured position. Unknown progress uses an indeterminate segment with no displayed percentage. The existing multi-file queue and neutral batch meter remain in place.
- [`creation.css`](../../../client/src/components/dashboard/creation.css) restores the 8 px rail and 12 px leading light, with a glow along the beam and around its head. While a file is uploading or awaiting confirmation, a light glint travels *inside* the measured fill. The drop target gets an outline while dragging, and the file glyph gives one short cue when that row begins uploading. Light mode uses the blue-gray document accent, dark mode uses a near-white beam with a silver-blue glow, and green means the server accepted the file.
- When the API confirms storage, the row immediately shows **Uploaded**, the check draws, and the already-full bar gets a 480 ms success sweep. The sweep does not change the percentage or block **Continue to brief**. Reduced motion keeps the correct state and progress visible without the sweeps, head pulse, or animated fill.

The two files above are the only application changes for this refinement. Upload events, validation, cancellation, retry, configuration, and navigation use the existing flow.

## Timing and verification

| Chromium test | Time from submit to **Uploaded** | Intermediate progress events |
| --- | ---: | ---: |
| Local 1.6 KiB PDF, light | 436 ms | 0 |
| Local PDF + 9.6 KiB DOCX, dark | 111 ms / 196 ms | 0 / 0 |
| Local 1.72 MiB TXT, light | 117 ms | 0 |
| 1.72 MiB TXT + PDF at 240 KiB/s, light | 7.52 s / 7.59 s | 22 / 0 |
| 1.72 MiB TXT + PDF at 240 KiB/s, dark | 7.62 s / 7.72 s | 22 / 0 |

[Raw timing observations](upload-timing.json). Times include project creation and server confirmation; these are local observations. The first two throttled checkpoints were 1% and 6% in both modes. The browser supplied no intermediate measurements for the unthrottled files, so the completion sweep is the visible feedback in that case.

- The live test verified the head advanced with measured progress, the file-row track shifted **0 px** between updates, and **Continue to brief** was available while the completion effect played. At 390 px with reduced motion enabled, the saved row reported 100% without animation.
- The Chromium D3 workflow passed validation, real multipart upload, cancellation, retry, partial failure and lost-response reconciliation on desktop, plus source selection, briefing and theme selection across 320–1440 px. Firefox and WebKit passed the cross-browser source and brief checks. The production build, Stage I design suite, and local Hallmark check passed.
- The final homepage/dashboard suite returned **32/33**. The homepage Lenis wheel test timed out sampling its first smooth-scroll frame in the full suite and passed when run on its own. All dashboard and theme-gallery cases passed.

Awaiting D3 visual approval.
