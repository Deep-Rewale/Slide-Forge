# Supported files: component shortlist

[Compare the four options](comparison.png) · [Current section](http://localhost:5173/#supported-files)

The comparison uses public component examples, including their original demo labels. SlideForge's actual groups are **PDF, DOCX, XLSX, CSV, PPTX, TXT and Images** (PNG, JPG/JPEG, WebP). The sample filenames and company logos in the examples are illustrative.

**Recommendation: A, with the small colored extension labels.** All seven groups can stay in view on desktop. The paper icons echo the dashboard's upload illustration. Keep the descriptions as text, and let Images span the last row on phones so the full list is readable.

## What each reference contributes

| Option | Component and visual reference | How it fits SlideForge |
| --- | --- | --- |
| A. File shelf | [Untitled UI File Icons](https://www.untitledui.com/resources/file-icons) and [File Card Collections by urmauur](https://21st.dev/@urmauur/components/file-card-collections) | Use seven folded sheets with small format labels, in color or gray. The second reference adds miniature text lines, tables and slide layouts. No need to wait for a format to scroll by. |
| B. Category folders | [Hairline Folder](https://hairlineui.com/ui/folder), [Icon Folder](https://21st.dev/@romanvasnev/components/icon-folder) and [LottieFiles’ grouped format list](https://21st.dev/community/sites?site=lottiefiles.com&section=06-section) | One folder each for Documents, Data and Media. Show the extensions outside the folders, even when closed. Opening a folder can reveal the existing descriptions. This takes the most vertical space. |
| C. Compact labels | [assistant-ui File](https://www.assistant-ui.com/elements/file) via [21st.dev](https://21st.dev/@assistant-ui/components/aui-file) and [Hairline Attachment chip](https://hairlineui.com/ui/attachment-chip) | Pair an icon with a format name in a wrapping row. The smallest option. Use SlideForge’s existing list rather than adding chat, download or upload behavior. |
| D. Moving strip | [Hairline Logo marquee](https://hairlineui.com/ui/logo-marquee) and [Logo Cloud](https://21st.dev/@shaban/components/logo-cloud-5) | Keep the desktop movement and pause button. Ease to a stop on hover, show a static grid on phones and with reduced motion, and keep the filter controls in place. Some file types will still travel out of view. |

For the category filter, [Hairline Segmented control](https://hairlineui.com/ui/segmented-control) and [Astryx Segmented Control](https://astryx.atmeta.com/components/SegmentedControl) demonstrate one visible selection, keyboard navigation and reduced-motion behavior. Keep **All / Documents / Data / Media** in the same position when switching. The current desktop control shifts when the pause button disappears.

MotionSites’ [Kindred](https://motionsites.ai/?prompt=kindred-dots-hero) and [Halden](https://motionsites.ai/?prompt=halden-port-hero) are broader spacing references for a compact row and a grid. The file-specific components above are closer fits for this section.

## What was checked

- Reviewed the local section at 1440 and 390 px, including the Data filter, plus the dashboard with a local test account fixture. The moving desktop strip fades part of the Images description. The phone version already uses a stationary two-column list.
- The [Untitled UI React package](https://unpkg.com/@untitledui/file-icons@0.0.9/package.json) declares MIT, React 18 or later and no runtime dependencies. Rendered the seven relevant icons in the default, gray and solid sets using the project's React 19 installation. The board shows default and gray.
- [Hairline's public components are MIT-licensed](https://hairlineui.com/license#components). Its segmented control and marquee list no extra npm dependencies; Folder uses `number-roll`. They target React 19 and Tailwind 4 with shadcn theme variables. Match SlideForge's existing tokens when adapting the selected pattern.
- On the Hairline demos in Chromium, Home, End and arrow keys changed the segmented selection. Enter opened the folder and Escape closed it. The marquee's playback rate reached zero on hover, and reduced motion produced a stationary list without a running animation.
- The 21st.dev examples were reviewed as visual references. Its daily free source allowance was exhausted. The comparison shows the assistant-ui **File** preview from 21st.dev, the official Untitled UI React icons, and crops of Hairline's public demos. No paid assets or new project dependencies were used.

This is a reference comparison for selection. No homepage implementation or application changes were made.
