# SlideForge · Supported files

[Open the local section](http://localhost:5173/#supported-files) · [PPTX hover](hover.png) · [Design references](../supported-files-references/README.md)

The shelf shows PDF, DOCX, XLSX, CSV, PPTX, TXT and Images together. The Images caption lists PNG, JPG, JPEG and WebP. At 680 px and below, the seven illustrations form two centered rows of four and three. All formats are visible without scrolling the list, filtering or hovering.

| Viewport | Shelf | Between the hero and workflow | Height of shelf |
| --- | --- | --- | ---: |
| Desktop · 1440 × 900 | [Light](light-1440.png) · [Dark](dark-1440.png) | [Light](light-1440-context.webp) · [Dark](dark-1440-context.webp) | 252 px |
| Tablet · 768 × 1024 | [Light](light-768.png) · [Dark](dark-768.png) | [Light](light-768-context.webp) · [Dark](dark-768-context.webp) | 231 px |
| Phone · 390 × 844 | [Light](light-390.png) · [Dark](dark-390.png) | [Light](light-390-context.webp) · [Dark](dark-390-context.webp) | 345 px |

## Components and setup

- The supplied [File Card Collections](https://21st.dev/@urmauur/components/file-card-collections) is adapted in [file-card-collections.tsx](../../client/src/components/ui/file-card-collections.tsx). [Untitled UI](https://www.untitledui.com/resources/file-icons) informed the folded corners and overlapping labels. The previews use SVG and a 2,876-byte crop of the existing lake photograph.
- [Hairline’s marquee](https://hairlineui.com/ui/logo-marquee) informed the response to hover and reduced motion. On a fine pointer, the hovered sheet lifts 4 px and tilts 3° over 240 ms. Its label stays upright. The shelf is stationary at rest, on touch devices and with reduced motion.
- [ProductTour.jsx](../../client/src/components/landing/ProductTour.jsx) supplies the seven supported groups as a semantic list. Each list item includes its format and caption as text. The [Playground](../../client/src/components/ui/demo.tsx) export separately renders all 18 supplied examples; all 18 were checked in the browser.
- The existing React 19, TypeScript, Tailwind 4, `@/components/ui` path and `cn` helper were sufficient. No new packages or shadcn CLI setup are required. Run `npm run dev` from `client/` for the local preview.

## Verification

- `npm exec -- tsc --noEmit` and `npm run build` passed. `npm run test:homepage` passed **22/22** tests.
- [Browser checks](review.json): 14 widths from 320 to 1920 px in both themes, including 680 and 681 px. No overlaps, clipped labels, horizontal overflow or browser errors. All seven hover states returned to rest without moving adjacent items. System theme switching and reduced motion passed.
- All 28 section-scoped axe scans reported zero violations and zero incomplete rules. Format labels measured at least 4.77:1 against their backgrounds. Six local Taste reviews reported no shelf findings. Hallmark reported no failures; its page-wide advisories concerned control heights, showcase text and font weight count.
- [Comparison with the saved production build](sections.json): all eight surrounding sections matched at six widths in both themes. Checks covered text, relative layout, font and color styles, links and media sources. Later sections shifted by the change in shelf height: about +82 px on the 1440 px desktop, −20 px on the 768 px tablet and −4 px on the 390 px phone in the reduced-motion comparison.
- The landing page JS and CSS chunks together grew by 4,967 bytes gzipped, including the inline thumbnail. The only initial image or video request recorded at the three screenshot widths was the existing hero photograph.

Screenshots and browser checks used a local production build in Chromium with desktop and emulated touch viewports. Physical devices, Safari and Firefox were not tested.
