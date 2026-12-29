# Navbar motion review

[Recordings and before/after pairs](index.html) · [Live homepage](http://localhost:5173/)

The recordings use the local production build. [Entrance and CTA](navbar.webp), [phone menu](mobile-menu.webp) and [theme reveal](theme-reveal.webp) sample browser animation timelines at 15–20 ms intervals with pauses between interactions. [FAQ and logo](anchor-scroll.webm) is a real-time Playwright recording. The WebPs show the choreography, not the device's frame rate.

## Motion

| Interaction | Timing | Behavior |
| --- | --- | --- |
| Top-of-page load | 300 ms | The bar fades and slides down 24 px. Labels fade in over 180 ms each, staggered by 30 ms. Skip on history restoration, deep links and reduced motion. Keyboard focus, scrolling and clicks cancel the entrance. |
| Navigation | 120 ms | Existing hover colors and active style. The selected destination stays active through long jumps. |
| Navbar CTA | 120 ms down / 180 ms up | Existing .985 scale and resting appearance. |
| Disclosure | 180 ms open / 120 ms close | Reversible 4 px fade and settle. Closing immediately makes links inert. |
| Menu and appearance icons | 120 ms opacity / 180 ms transform | Crossfade the original glyphs in the same grid cell. |
| Appearance | 560 ms | One click on the sun or moon switches themes. The circular clip expands from the button to the farthest viewport corner. An interrupted reveal yields to the latest choice. |

CSS handles control feedback. The Web Animations API uses the shared timing tokens for entry and reversible menu playback. The View Transition API supplies old and new root snapshots. Unsupported browsers switch palettes directly. Reduced motion bypasses all of these effects. No animation dependencies were added.

Lenis remains the only wheel smoother. Native links retain browser history, focus, touch and keyboard behavior. The scroll hook handles interruptions, highlights and restoration. The gallery defers inserting sticky space while navigation passes through it. Grid resize measurements are batched outside ResizeObserver delivery to avoid a WebKit loop at the responsive breakpoint.

## Evidence

- [Homepage regression output](tests.txt), production build and TypeScript checks.
- [Layout and accessibility](layout.json): 27 widths, 320–1920 px, for guests and simulated signed-in users in both themes. 108 layouts without overlap or overflow and 36 clean scoped axe scans. Of 22 settled Chromium comparisons against the saved baseline, 16 were identical; the other six differed by at most seven anti-aliased pixels at the desktop CTA edge.
- [Motion and navigation](motion.json): entry, palette pairs, SVG fills/strokes, preview colors, image and video sources and filters, system mode, reversals, destination accuracy, history, keyboard focus, touch emulation and deep links. Chromium's layout-shift observer reported no shifts during theme changes.
- [Frame sampling](frames.json): requestAnimationFrame callbacks during both reveals in headless Playwright, measured separately from the WebP captures. Intervals are milliseconds, not guaranteed display rates. Desktop Windows WebKit ran slower than the other engines. Physical devices, Safari hardware acceleration, high-refresh displays and screen-reader speech were not tested.

## References

The circular transition follows the interaction in [Magic UI's Animated Theme Toggler](https://magicui.design/docs/components/animated-theme-toggler). [Hairline Morphing Nav](https://hairlineui.com/ui/morphing-nav) informed reversal, [21st.dev Navbar 1](https://21st.dev/@preetsuthar17/components/navbar-1) the original navigation reference, and Astryx TopNav and focus guidance the keyboard review.

The local Hallmark render check had no failures. Its size and font advisories concern the approved control heights, presentation mockup and existing type scale. Static checks in isolation also flagged the unused default example logo and focus rules defined in shared CSS. Taste reported page weight, the signed-out session request and an existing source-verification control outside the navbar. The 21st.dev check used a generic motion example to keep project code local.
