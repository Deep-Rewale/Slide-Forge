# SlideForge Hero · Phase 2, Stage 2

[Open the local homepage](http://localhost:5173/) · [Ranked reference comparison](REFERENCES.md) · [Raw verification](verification.json)

## What to review

| View | Captures |
| --- | --- |
| Desktop | [Light](desktop-light.png), [dark](desktop-dark.png), [frame straightened on scroll](desktop-light-straight.png), [navbar underline](navbar-hover-light.png) |
| Tablet | [Light](tablet-light.png), [dark](tablet-dark.png) |
| Phone | [Light](phone-light.png), [dark](phone-dark.png) |
| Silent recordings | [Desktop: navbar hover, scroll, deck wipes and theme change](hero-desktop.mp4), [phone: touch selection and theme change](hero-phone.mp4) |

The headline, actions, deck selector and editor share a centerline. The Hero uses SlideForge’s solid paper surface in both themes. The desktop editor tilts at the top of the page, straightens with scroll and returns to its starting angle when you scroll back. Phones show the full slide instead of shrinking the editor’s controls. Reduced motion skips the tilt and wipes.

The deck selector has five choices and a traveling selection fill. Each deck wipes across the frame over 700 ms. During a rapid change, the current image stays under the new wipe rather than flashing back to the last settled deck. The navbar’s text underline grows left to right over 360 ms and retracts on pointer exit. It appears immediately on keyboard focus. The one-click circular appearance reveal remains in place.

## Verification

- Vite production build, TypeScript and all **29 homepage tests** passed. The suite covers interrupting deck wipes, keyboard and touch selection, hover and focus, theme reversal, sticky anchors, history, reduced motion, and guest and authenticated navigation.
- Local Playwright checks passed in **Chromium, Firefox and WebKit**. The layout check covered **34 light/dark combinations** from 320 to 1920 px, including short landscape. Eight automated axe scans of the Hero found no violations.
- Compared to the saved pre-Hero build, navbar geometry, surface and link text matched at phone and desktop widths. Supported files, Features, the example gallery, FAQ and footer retained the same widths, heights, text, links and backgrounds in the sampled states.
- The homepage test measured **178.67 kB gzip** of initial JavaScript and CSS. The first deck’s image is **69.4 kB desktop** or **35.3 kB phone**; other decks load on selection. The scroll trace in `verification.json` shows frame intervals for a local Chromium wheel trial against the saved build. These timings are local observations, not field performance.
- Hallmark’s static floor check passed. Its browser-render tier could not run without `puppeteer-core`; the local Taste review, Playwright captures and axe checks provide the visual and accessibility coverage. The Taste scan also flagged the guest auth request returning 401, an existing lower-page tap target and page-wide media transfer. Physical devices and manual screen-reader testing were not covered.

## Implementation and artwork

`client/src/components/landing/ProductHero.jsx`, `hero.css`, `PresentationShowcase.jsx`, `showcase.css`, and `useShowcaseScroll.js` contain the Hero. It uses the existing Lenis integration, CSS and the browser's Web Animations API. The removed rims and keyboard-focus styling are handled by the landing and shared styles.

The five sample presentations were opened in SlideForge’s actual editor using local synthetic data. The resulting WebP images are in `client/src/components/landing/assets/hero/`. The Research Report reuses the [existing Grasslands photograph](https://images.unsplash.com/photo-1501854140801-50d01698950b) under the [Unsplash license](https://unsplash.com/license). The rest of the artwork renders through SlideForge’s presentation themes. The interface theme does not recolor the slides.
