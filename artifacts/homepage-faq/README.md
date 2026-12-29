# SlideForge FAQ · Option A

[Live FAQ](http://localhost:5173/#faq) · [Accordion motion](accordion.webp)

The full section in local Chromium, captured from production builds at the same viewport widths. The first answer is open in each capture. The animated WebP samples the actual transitions at 16 ms intervals with pauses between selections.

| Viewport | Light | Dark |
| --- | --- | --- |
| Desktop · 1440 × 900 | [Before](before-light-1440.png) / [After](light-1440.png) | [Before](before-dark-1440.png) / [After](dark-1440.png) |
| Tablet · 768 × 1024 | [Before](before-light-768.png) / [After](light-768.png) | [Before](before-dark-768.png) / [After](dark-768.png) |
| Phone · 390 × 844 | [Before](before-light-390.png) / [After](light-390.png) | [Before](before-dark-390.png) / [After](dark-390.png) |

## Verification

- Production build, TypeScript and [23 homepage tests](tests.txt) passed.
- [Browser checks](audit.json): 22 viewport sizes from 320 to 1920 px in both themes. All six answers were exercised in each layout, with 264 keyboard or emulated touch selections. The smallest question target was 64 px high. No horizontal overflow, overlapping rows or clipped open answers were found. The heading matched the gallery's computed typography in all 44 layouts.
- 56 scoped axe scans found no violations or incomplete checks. Enter and Space, focus retention and the accessible question/answer relationships were checked. Reduced motion bypassed the transitions. With normal motion, the 240 ms indicator and panel transitions settled correctly after rapid reversals on desktop, tablet and phone.
- [12 comparisons](regression.json) found identical FAQ text and zero changed pixels above the FAQ through Presentation Examples in the reduced-motion layout. Closing section and footer text, relative geometry, typography, colors and links matched.
- Verification used Chromium and its accessibility tree. Physical devices, screen-reader software, Safari and Firefox were not tested.

## Design references

[Tailark Mist 2](https://oss.tailark.com/view/mist-faqs-2?theme=light) informed the split layout. [Hairline FAQ](https://hairlineui.com/ui/faq-accordion) informed the folding plus and synchronized answer motion. [21st.dev's split FAQ](https://21st.dev/@tommyjepsen/components/faq-section) informed the width comparison. Astryx CollapsibleGroup and token references informed single-panel behavior and the motion review. SlideForge's existing component, color and motion tokens carry the implementation.

Hallmark's render review had zero failures. Its advisory about balanced headings is covered by the shared landing rule; FAQ buttons have no disabled state. The other size and weight advisories concerned the broader homepage. Six local Taste inspections reported no FAQ findings. The 21st.dev check used a generic example to keep the application source local.
