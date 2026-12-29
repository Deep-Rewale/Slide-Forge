# SlideForge: Obsidian Studio

Obsidian Studio is implemented in the existing React app. The marketing site uses an optical grid, illuminated source material and an editorial type scale. The signed-in app presents the same brand through a project register, a source/evidence workbench, and a dedicated editing stage. The earlier concepts and captures are historical; the screenshots here show the running app.

## Visual system

| Role | Implementation |
| --- | --- |
| Canvas / panels / raised controls | Obsidian `#0B0C10`, charcoal `#14161D`, raised graphite `#1B1E27`. The editor stage uses its own cooler graphite surface and a subdued dot grid. |
| Type / dividers | White `#F8F8FC`, muted text `#A4AABA`, rules `#292D39`. Space Grotesk for display and IBM Plex Sans for working UI, served locally; Instrument Serif is used for the opening counter. |
| Accent and status | Ice violet `#C3BAFF`; violet outline/background for selected rows and focus. Separate mint, amber, rose and blue denote success, warning, critical and informational states. |
| Geometry and scale | 1 px rules, approximately 4–6 px control radii, a 60 px command header and 216 px app rail on desktop, distinct editor command/status bars, bounded reading and form widths. |
| Motion | 120 ms direct feedback, 180 ms state cues and roughly 220–240 ms form/panel entrances. GSAP owns the homepage camera, reel and masked hero type; Three.js owns rendering. CSS owns direct control feedback, and Framer Motion handles the dashboard creation form. |

## Reference decisions

Five targeted MotionSites searches covered dark editorial software, black dashboards and document queues, cinematic scroll and kinetic type, 3D materials and transformations, and shader/fluid/pointer effects. Both design catalog parts were checked. Selected principles:

- [Video Editor / Glaze](https://motionsites.ai/?prompt=video-editor), **free brief opened**: separate the loader, hero optics and working area; let the opening release the page when real assets settle. Use a timeline-like view for product evidence.
- [Liquid Glass CTA](https://motionsites.ai/?prompt=liquid-glass-cta), **free brief opened**: give the release its own optical lighting. Use a local shader instead of a video, and keep the foreground readable.
- [Freight Command](https://motionsites.ai/?prompt=freight-command), **premium public preview/metadata**: keep the list and selected detail visible together, and place status where it belongs in the queue.
- [Crystal Scroll](https://motionsites.ai/?prompt=crystal-scroll), **premium metadata**, and [Cast and Render](https://motionsites.ai/?prompt=cast-and-render), **free listing; brief rate-limited**: material and lighting changes distinguish chapters. Their implementations were not retrieved.
- MotionSites background cards included Prism Ring, Violet Fan, Eclipse Ring, Cyber Sphere, Emerald Grid and Copper Fibers. Prism Ring and Violet Fan informed directional light, refraction and negative space. The actual background video download required a plan. No MotionSites source, preview, or video ships in the app. MotionSites plans: https://studio.motionsites.ai/pricing
- [MyTech Upgrade](https://mytechupgrade.com/) informed the sequence of short statements and concrete demonstrations; [Valentime](https://valentime.noomoagency.com/) informed changes in camera distance from one narrative beat to the next; [WebGi Jewelry](https://webgi-jewelry.vercel.app/) informed the emphasis on material edges, readable surfaces and directional lighting.

### React Bits in the implementation

The free JavaScript + Tailwind registry was reviewed for Split Text, Blur Text, Light Rays, Magnet, Aurora, Target Cursor and Crosshair. Selected code is vendored or adapted locally with the React Bits license; there is no Pro package or new runtime dependency.

- [Split Text](https://reactbits.dev/text-animations/split-text) and [Magnet](https://reactbits.dev/animations/magnet): retained and tuned the existing local integrations. The former masks and staggers characters in the hero; the latter moves only the decorative arrow, keeping the actual link stationary.
- [Blur Text](https://reactbits.dev/text-animations/blur-text): adapted the focus preset into the closing headline with a short word stagger. It is visible immediately with reduced motion.
- [Light Rays](https://reactbits.dev/backgrounds/light-rays): adapted directional angular falloff, ray bands and value noise into a capped, on-screen-only WebGL shader. Pointer input tilts the light; a CSS fallback covers mobile, reduced motion and WebGL failures. The hero’s CSS field and reticle are local and keep the native pointer.

## What changed in the app

- **Homepage:** asset-driven black opening; title-case editorial hero, a cursor-steered 3D document stack and optical grid; six workflow chapters including the new close-up review composition. The copy, scene movement and evidence stay in the same product example, from upload to native editable PPTX. Distinct lower sections include the source verification bench, selectable feature workspace, scrollable slide filmstrip, format inventory, FAQ, closing light field and masthead-scale footer.
- **3D:** six original SlideForge GLBs, with refitted, cursor-reactive opening optics, new material colors, per-shot rim lighting, floor/background and exposure, and new scrubbed orbital paths. The review chapter reshoots the composition model with a closer lens, different clip range and review guide; it adds a shot without another GLB. The renderer draws just the active scene and is shared. Parts of the workflow use sticky copy or a sticky visual. Reverse, fast and direct scrolling are tested. Static plates remain in document flow and cover the slow-network, no-WebGL and reduced-motion paths.
- **Authentication:** split diagram/form composition; form-first mobile layout, taller fields and semantic validation colors. Registration, cookies, sign-in and return-to-route use the existing logic.
- **Dashboard:** persistent navigation and account controls, a searchable status-filtered register, row actions and real presentation statuses from the most recently updated project. Row-shaped loading and inline retry replace generic card placeholders. The current project API has no aggregate recent-deck endpoint.
- **Projects:** dedicated source and presentation views. The source view pairs upload, progress, processing and retry/delete actions with inline extracted text, sheets, tables, images, references and metadata. On mobile, the reader replaces the queue until closed. Planning still submits real processed source IDs and exposes the saved outline and generation controls.
- **Editor and Quality:** separate document and command bars, dark surrounding stage with slide-theme colors preserved, scrollable filmstrip, contextual controls and an expandable speaker-note preview. Selected text boxes have pointer resize with centerline guides; numeric sliders and keyboard controls remain available. The Quality inspector consolidates severity, currentness, categories, slide findings and recommendations with the existing polling, stale guards, retry/rerun and slide navigation. Autosave, Undo/Redo, chart/table editing and export continue through the same services.

## Performance and verification

Measured from unique production route requests in Chromium; decimal kB gzip, excluding fonts, imagery, API and cache hits. The combined values are not an estimate of memory use.

| Route or asset | Size |
| --- | ---: |
| Homepage, static/reduced-motion | 138.41 kB JS / 16.75 kB CSS |
| Homepage, after 3D loads | 348.01 kB JS / 16.75 kB CSS; closing shader adds 1.72 kB JS when visible |
| Dashboard | 178.91 kB JS / 9.74 kB CSS |
| Project | 140.28 kB JS / 9.74 kB CSS |
| Editor | 147.61 kB JS / 14.53 kB CSS |
| Geometry | 724.6 kB total over six lazy GLBs; 92.4–178.8 kB each |
| Graphics | Shared 255.8 kB WebP atlas; six WebP fallback posters total 258.8 kB |

Under 1000 px (and on short viewports, reduced motion, data saver or missing WebGL), the story uses posters; 1024 px gets the lower render tier. The closing shader is limited to eligible desktop viewports. Auth and workspace routes do not load the hero shaders or 3D scene bundle. Chromium was checked at 1440, 1024, 768, 390 and 320 px.

The production build, 12 homepage tests, 8 editor/Quality tests, 422 API smoke checks, 16 Phase 6 tests, 30 Phase 7 tests and 144 PPTX structure checks passed. The standalone PPTX verifier wrote nine fixture decks to an isolated output folder. A second check walked the actual app connected to an isolated local API and MongoDB: register, create project, upload and process four files, inspect an extracted Excel sheet, plan six slides through the deterministic test provider, run Quality, autosave an edit, download and validate the generated 147,104-byte PPTX, and sign out/sign in with the protected-route return.

Desktop WebGL was exercised in Chromium with software rendering, and touch and reduced motion were emulated. The browser test used the deterministic provider. PPTX verification inspected OOXML; visual checks in desktop PowerPoint were outside this run. The workspace recording uses representative API fixtures for repeatable states; the `live-*` captures come from the real API run.

## Browser captures

| Area | Evidence |
| --- | --- |
| Homepage | [Full scroll recording](../artifacts/obsidian-studio/homepage-motion.mp4) · [Animated hero](../artifacts/obsidian-studio/homepage-hero.jpg) · [Full desktop](../artifacts/obsidian-studio/homepage-1440.jpg) · [Full mobile](../artifacts/obsidian-studio/homepage-390.jpg) |
| Responsive homepage top | [1440 px](../artifacts/obsidian-studio/homepage-top-1440.jpg) · [1024 px](../artifacts/obsidian-studio/homepage-top-1024.jpg) · [768 px](../artifacts/obsidian-studio/homepage-top-768.jpg) · [390 px](../artifacts/obsidian-studio/homepage-top-390.jpg) · [320 px](../artifacts/obsidian-studio/homepage-top-320.jpg) |
| Production story | [Opening](../artifacts/obsidian-studio/opening.jpg) · [Upload](../artifacts/obsidian-studio/scene-upload.jpg) · [Extract](../artifacts/obsidian-studio/scene-understand.jpg) · [Plan](../artifacts/obsidian-studio/scene-create.jpg) · [Compose](../artifacts/obsidian-studio/scene-edit.jpg) · [Review](../artifacts/obsidian-studio/scene-refine.jpg) · [Export](../artifacts/obsidian-studio/scene-export.jpg) · [Closing light](../artifacts/obsidian-studio/closing-light-field.jpg) |
| Authentication | [Sign-in](../artifacts/obsidian-studio/sign-in.jpg) · [Registration](../artifacts/obsidian-studio/register.jpg) · [Mobile sign-in](../artifacts/obsidian-studio/login-390.jpg) |
| Workspace | [Recording](../artifacts/obsidian-studio/workspace-motion.mp4) · [Dashboard](../artifacts/obsidian-studio/dashboard.jpg) · [Drag and drop](../artifacts/obsidian-studio/project-drop.jpg) · [Uploading](../artifacts/obsidian-studio/project-upload.jpg) · [Processing](../artifacts/obsidian-studio/project-processing.jpg) · [Live document reader](../artifacts/obsidian-studio/live-document.jpg) · [Live planning](../artifacts/obsidian-studio/live-planning.jpg) |
| Editor | [Selected element](../artifacts/obsidian-studio/editor.jpg) · [Quality findings](../artifacts/obsidian-studio/editor-quality.jpg) · [Export feedback](../artifacts/obsidian-studio/editor-export.jpg) · [Mobile editor](../artifacts/obsidian-studio/editor-390.jpg) · [Mobile Quality](../artifacts/obsidian-studio/editor-quality-390.jpg) |
| Mobile product | [Dashboard](../artifacts/obsidian-studio/dashboard-390.jpg) · [Source queue](../artifacts/obsidian-studio/project-390.jpg) · [Document reader](../artifacts/obsidian-studio/document-inspector-390.jpg) · [Registration](../artifacts/obsidian-studio/register-390.jpg) |
