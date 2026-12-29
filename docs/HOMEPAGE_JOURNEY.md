# SlideForge homepage: Follow the evidence

The homepage now follows a single quarterly review from source files to an editable PowerPoint. The six existing steps and their anchors are preserved. The signed-in Obsidian product and account screens are outside this change: sign-in, registration, dashboard, project workspace, document inspector, planning, editor, and Quality. Authentication, APIs, and export services are unchanged.

## What changed

- **Opening and hero.** The asset counter still measures the poster, its decode, and both fonts. The document marks drift toward the eventual hero composition as a diagonal aperture opens. The hero has a curved violet light field, a depth guide and a pointer-steered camera. Its poster and CTA work while WebGL loads.
- **One 3D space.** Five exhibits cover the six beats, with build and review taking place on the same editor rig. SlideForge’s original GLBs supply the pages, spreadsheet, charts, editor and deck. The old per-model floor and calibration rings were removed from the live staging. A shared environment, light guides, fog and sparse depth specks frame the exhibits. Four pieces of evidence cross the gap between stations, from extracted cells to chart bars to selected layers beneath the assembled export.
- **Camera and type.** The viewport holds a single dock; scroll takes the camera laterally past the exhibits, pushes in for review, and brings the presentation into a closing pool of light. The chapter folios and accent lines move in different directions while native page scroll carries the copy. The dock shows the chapter, source coordinate and progression. Because pose and travel are driven by scroll position, reversing direction undoes the same movement. Large jumps go directly to the relevant shot.
- **Source verification, features and examples.** A continuous edge line and shifting diagonal light connect the demonstrations into a second passage. Their tabs, filmstrip, FAQ and links behave as before. The last passage assembles a fan of three native-style slide illustrations over the closing light field and resolves the source line at a delivery mark above the footer.

## References and implementation

MotionSites catalog and targeted searches covered cinematic scroll, ambient depth, optical shaders and product reveal. [Freight Scroll Hero](https://motionsites.ai/?prompt=freight-scroll-hero) was available as a free brief; its single scrubbed climb informed the decision to use one spatial track. The [Anveril](https://motionsites.ai/?prompt=anveril) listing informed the narrow violet prism field; the brief was rate-limited. [Monolith Hero](https://motionsites.ai/?prompt=monolith-hero) and [Intelligence Layer](https://motionsites.ai/?prompt=intelligence-layer) supplied public composition references for silhouette, negative space and a clear destination. The Prism Ring, Blue Ribbon and Eclipse Ring background cards informed curved refraction, direction and a restrained edge light. Particle Self, Saffron Field, and the premium backgrounds were reviewed as public catalog cards. The implementation uses original SlideForge art and code.

The free React Bits JS + Tailwind implementations of [Light Pillar](https://reactbits.dev/backgrounds/light-pillar) and [Particles](https://reactbits.dev/backgrounds/particles), plus the [Aurora](https://reactbits.dev/backgrounds/aurora) reference, were reviewed. The new Three.js field and evidence geometry are custom. The prior local, free React Bits adaptations remain: Split Text for hero type, Magnet for CTA arrows, Blur Text for closing type, and Light Rays for the closing accent. No dependency was added.

GSAP ScrollTrigger samples the hero and story. Three.js renders one story canvas and keeps only nearby models resident; the six GLBs share a local atlas. The narrow, short, reduced-motion, data-saving and no-WebGL paths retain regular-flow illustrations; no graphics bundle is required to read the workflow. The closing Light Rays context is loaded only on eligible, visible desktop sections. CSS handles the lighter middle and closing transitions, with static composition where scroll-driven CSS animation is unavailable.

Use every MotionSites design, and build, save and make images and videos with Studio, on a MotionSites Studio plan: https://studio.motionsites.ai/pricing

## Verification

- Chromium checks at 1440, 1024, 768, 390 and 320 px covered normal, reverse and fast scroll, direct fragments and browser Back, touch controls, reduced motion, slow assets, disabled WebGL, and context loss on route exit. Dashboard, project and editor routes made no marketing 3D requests.
- Unique production requests measured **138.79 kB JS / 19.36 kB CSS gzip** before 3D and **350.86 kB JS / 19.36 kB CSS gzip** with the story loaded. The late closing shader adds about 1.72 kB JS gzip. Geometry totals 724,628 bytes across the six GLBs, with one shared 255.8 kB WebP atlas.
- The production build, 13 homepage tests, 422 smoke checks and 144 standalone PPTX structure checks passed. PPTX packages were inspected as OOXML in isolated output; desktop PowerPoint was not used.
- Captures use Chromium with software WebGL and an intentionally delayed poster so the opening handoff is visible. Narrow screens and reduced motion use the illustrated sequence; physical mobile GPUs and other desktop browsers were outside this check.

## Browser evidence

| View | Captures |
| --- | --- |
| Desktop | [Opening](../artifacts/homepage-journey/opening.jpg) · [Live hero](../artifacts/homepage-journey/hero-live.jpg) · [Full page, reduced motion](../artifacts/homepage-journey/full-1440.jpg) |
| Six beats | [Upload](../artifacts/homepage-journey/scene-upload.jpg) · [Extract](../artifacts/homepage-journey/scene-understand.jpg) · [Cells-to-chart handoff](../artifacts/homepage-journey/handoff-cells-to-chart.jpg) · [Plan](../artifacts/homepage-journey/scene-create.jpg) · [Build](../artifacts/homepage-journey/scene-edit.jpg) · [Review](../artifacts/homepage-journey/scene-refine.jpg) · [Export](../artifacts/homepage-journey/scene-export.jpg) |
| Middle and closing | [Source verification](../artifacts/homepage-journey/proof.jpg) · [Features](../artifacts/homepage-journey/features.jpg) · [Examples](../artifacts/homepage-journey/examples.jpg) · [Supported files](../artifacts/homepage-journey/formats.jpg) · [FAQ](../artifacts/homepage-journey/faq.jpg) · [Final reveal](../artifacts/homepage-journey/final-reveal.jpg) · [Footer](../artifacts/homepage-journey/footer.jpg) |
| Responsive | [1024 px live stage](../artifacts/homepage-journey/story-1024.jpg) · [768 px illustrated stage](../artifacts/homepage-journey/story-768.jpg) · [390 px full page](../artifacts/homepage-journey/full-390.jpg) · [390 px final reveal](../artifacts/homepage-journey/final-reveal-390.jpg) · [320 px hero](../artifacts/homepage-journey/top-320.jpg) |
