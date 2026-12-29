# SlideForge motion research

## MotionSites references

Targeted MotionSites MCP searches covered cinematic entrances and preloaders, kinetic typography and navigation, sticky and horizontal scroll, parallax and media masks, 3D cameras and object transformations, shader and liquid effects, cursor and magnetic interactions, and product showcases and workspace feedback. The full design catalog and free animated background catalog were also reviewed.

| Reference | Access verified | Idea for SlideForge |
| --- | --- | --- |
| [Video Editor (Glaze)](https://motionsites.ai/?prompt=video-editor) | Free brief opened | Hand off from an asset-aware loader through a mask, then reveal the headline and product. Use Signal’s actual font and poster readiness; omit the reference’s fixed minimum wait. |
| [Freight Scroll Hero](https://motionsites.ai/?prompt=freight-scroll-hero) | Free brief opened | Couple camera movement to scroll, with the subject held in frame long enough to read the copy. Use native scroll, GSAP ScrollTrigger and the existing Three.js renderer for Signal’s input-to-export chapters. |
| [Box Set](https://motionsites.ai/?prompt=box-set) | Free brief opened | Choreograph separate objects into one deliverable. Stage the original Blender clips so the document opens, spreadsheet rows resolve into bars, slide layers settle together, and the editable PowerPoint is given a final camera hold. |
| [Liquid Glass CTA](https://motionsites.ai/?prompt=liquid-glass-cta) | Free brief opened | Use the shift in light and surface to mark the final CTA, with small, responsive link interactions. Use a local gradient/light sweep and CSS rather than streaming the reference video. |
| [Vision Reveal](https://motionsites.ai/?prompt=vision-reveal), [Jellyfish Scroll](https://motionsites.ai/?prompt=driftlab-hero), [Outfit Drop](https://motionsites.ai/?prompt=outfit-drop) | Listed free; prompt access stopped at the daily limit | Additional discovery references for typography, scroll depth and the idea of responding visibly to a drop. No implementation claims from these entries. |
| [Cinematic Landing Page](https://motionsites.ai/?prompt=cinematic-landing-page), [Scroll Marquee](https://motionsites.ai/?prompt=scroll-marquee), [Hover Ink](https://motionsites.ai/?prompt=hover-ink), [Label Workspace](https://motionsites.ai/?prompt=label-workspace), [Job Dashboard](https://motionsites.ai/?prompt=job-dashboard) | Premium metadata only | Entrance, lateral media motion, fluid pointer effects and productivity-screen research leads. No premium prompts or source retrieved. |
| Violet Fan, Prism Ring, Blue Silk, Copper Fibers, Candy Nebula and Fuzzy Ball | Listed free; moving preview cards | Violet Fan and Prism Ring suggest grazing indigo light and optical depth. Use them as color and pacing studies; the homepage uses original/local artwork. |

The free briefs are design descriptions. The implementation uses SlideForge’s own code and artwork. MotionSites plan details: https://studio.motionsites.ai/pricing

## React Bits

The reviewed official free JavaScript + Tailwind entries were [Split Text](https://reactbits.dev/r/SplitText-JS-TW.json), [Magnet](https://reactbits.dev/r/Magnet-JS-TW.json) and [Light Rays](https://reactbits.dev/r/LightRays-JS-TW.json). [Blur Text](https://reactbits.dev/text-animations/blur-text) and [Target Cursor](https://reactbits.dev/animations/target-cursor) were evaluated from their public demos/descriptions.

- Adapt Split Text’s masked GSAP character reveal for the second hero line. Preserve the complete heading for assistive technology and reveal immediately when motion is reduced.
- Adapt Magnet’s local pointer attraction for the decorative CTA arrow only. The link’s hit area and keyboard focus remain stationary. The effect applies to a fine pointer and stops on leave.
- Light Rays is a useful shader study. A restrained light sweep and rim-light shift can provide the required depth without adding a second WebGL canvas. Avoid blur on reading surfaces and keep the native cursor in productivity screens.

## Motion system and screen mapping

- **Timing:** 120 ms for direct feedback, 180 ms for editor/UI state changes, 240 ms for route and panel entrances, 420–700 ms for homepage transitions. Use an ease-out curve (`cubic-bezier(.22, 1, .36, 1)`), 24–30 ms character stagger, and cap card stagger at 100 ms. Scroll choreography progresses with the user’s scroll; no scroll hijacking.
- **Homepage:** the loader wipes into the hero; GSAP owns the split reveal. The Three.js renderer owns orbit, rim light and the Blender animation clips; ScrollTrigger drives their playheads, with a hold after assembly. Use CSS shutters and directional motion for the section accents and example gallery. Keep the example rail user-controlled horizontally. Finish with a PowerPoint beat and small CTA, navigation and footer responses.
- **Authentication:** use a short form arrival, immediate focus indicators, press feedback and the existing real submit state. Successful navigation hands over to the dashboard without delaying authentication.
- **Dashboard:** use a short page arrival, bounded card stagger and hover feedback, loading skeletons and a quiet empty-state entrance.
- **Project workspace:** acknowledge file drag and upload immediately, interpolate real progress, and animate the arrival of document previews, source highlights, planning forms and new statuses. Keep text and controls available as soon as state changes.
- **Presentation editor:** animate the slide art on selection without remounting editing controls. Use immediate selection and resize feedback, short inspector and Quality transitions, and transient feedback for undo/redo and export completion. The editor must remain responsive while these animations settle.
- **Reduced motion:** skip the loader and 3D, show posters and content immediately, suppress spatial transitions and pointer attraction, and retain focus, selected states and text/progress feedback.

## Browser verification

The production build passed, along with all 12 homepage and 7 Quality workspace Chromium tests. The homepage test verifies that reduced-motion users do not request the text animation, and that the masked letter elements are removed after the entrance. The static homepage uses **137.14 kB JS / 14.64 kB CSS gzip**, compared with **136.40 kB JS / 13.89 kB CSS** in the previous Signal build. On animated visits the text effect loads asynchronously during the intro; if it misses the handoff, the headline stays visible. The six scenes still share one lazy-loaded Three.js renderer.

- [Homepage motion](../artifacts/signal-motion/homepage-motion.mp4) includes the loader handoff, hero and all five workflow chapters through the PowerPoint reveal, plus the example gallery and footer. [Desktop full page](../artifacts/signal-motion/homepage-1440.jpg) · [Mobile full page](../artifacts/signal-motion/homepage-390.jpg).
- [Application motion](../artifacts/signal-motion/workspace-motion.mp4) covers authentication, project cards, file drop and processing feedback, document preview, slide selection and resizing, undo/redo, Quality and export. The browser used fixture API responses and downloaded an existing sample PPTX. The [capture folder](../artifacts/signal-motion/) also contains stills of the key states.
