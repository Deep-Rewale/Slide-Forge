# D2.3 · Source Studio review

[Open the populated local preview](http://127.0.0.1:4183/review). It runs the production build against a separate local SlideForge API and database with sample files and a saved presentation. [Open the regular dashboard](http://localhost:5173/dashboard) to review your own projects.

## Screens and recording

| Review | Files |
| --- | --- |
| Comparisons | [Previous → updated Source Studio](source-studio-before-and-after.png) · [Approved Dashboard → Source Studio](dashboard-and-source-studio.png) |
| Workspace | [Desktop light](source-studio-light.png) · [Desktop dark](source-studio-dark.png) · [Phone light](source-studio-mobile-light.png) · [Phone dark](source-studio-mobile-dark.png) |
| Read-only evidence | [Text](evidence-text-dark.png) · [Table](evidence-tables-dark.png) · [Image](evidence-images-dark.png) · [Phone](evidence-mobile-dark.png) |
| Presentations | [Desktop](presentations-dark.png) · [Phone](presentations-mobile-dark.png) |
| Empty and loading | [Sources empty](source-studio-empty.png) · [Sources loading](source-studio-loading.png) · [Presentations empty](presentations-empty.png) · [Presentations loading](presentations-loading.png) |
| Walkthrough | [Search, inspect, switch appearance, and open presentation details (12 seconds)](source-studio-walkthrough.mp4) |

The screenshots use isolated review data. The local preview uses separately seeded files, so file names and slide artwork can differ from the captures.

## Changes and reuse

- `client/src/components/dashboard/WorkspaceShell.jsx`, `client/src/pages/DashboardPage.jsx`, and `client/src/layouts/AppLayout.jsx` share the approved navigation, logo, recent projects, expandable search, appearance controls, and account menu. The existing [Aceternity Sidebar](https://ui.aceternity.com/components/sidebar) and [Gooey Input](https://ui.aceternity.com/components/gooey-input) implementations remain the reference.
- `client/src/pages/ProjectPage.jsx` and `client/src/pages/sourceStudio.css` apply the dashboard’s tokens and type hierarchy. The project name, real source counts, and planning action lead the page. The source library and evidence reader sit side by side when space allows and stack on smaller screens.
- `client/src/components/dashboard/Creation.jsx` and `client/src/components/files/UploadDropzone.jsx` reuse the dashboard’s [pixel-grid uploader](https://ui.aceternity.com/components/file-upload) with the existing picker, drag-and-drop, server limits, and progress reporting.
- `client/src/components/files/FileRow.jsx`, `client/src/components/files/DocumentInspector.jsx`, and `client/src/components/dashboard/Controls.jsx` use the shared action menu, icon buttons, and loading skeletons. Inspect and Close return keyboard focus to the appropriate place. The inspector retains extracted text, tables, sheets, image metadata, references, and file details.
- `client/src/components/dashboard/Library.jsx` reuses the D2.1 [Lightswind](https://lightswind.com/) cards, artwork interactions, and skeletons, with the existing planning form, presentation details, editor link, download, and deletion flows.

## Verification and limits

- Production build, homepage/dashboard/theme gallery suite (33/33), account UI suite (8/8), and Stage I design suite passed.
- Local Playwright verified the workspace on Chromium, Firefox, and WebKit; Chromium covered 320, 390, 768, and 1024 px layouts, light/dark/system, reduced motion, loading and empty states, file validation, upload, file actions, navigation, and keyboard focus.
- The isolated SlideForge API and MongoDB check exercised upload and extraction, retry after a failed extraction, text/table/sheet inspection, authenticated image rendering, planning, file and presentation deletion, and editor navigation. Planning used the repository’s mock AI provider.
- Dashboard sidebar, top bar/search, upload section, project cards, and presentation cards had identical before/after screenshots with the same fixture and viewport.
- Axe reported no violations in the reviewed evidence and presentation views on light and dark desktop and dark phone. The text/background combinations it flagged for manual contrast review were at least 5.21:1 in light mode and 5.90:1 in dark mode.
- On a local production-build run, source rows were ready in about one second. The initial Sources view deferred extracted-content requests, image bytes, and slide covers.
- Ctrl/⌘K focuses the existing expandable search. There is no separate command-menu implementation in this checkout.
- Image pixels use the existing presentation-scoped image endpoint. A source with no matching catalog rendition still shows the image metadata returned by extraction.

D2.3 is awaiting visual approval before D3.
