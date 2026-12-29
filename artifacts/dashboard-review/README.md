# SlideForge dashboard and typography review

**24 December 2026 · [Open the authenticated dashboard](http://localhost:5173/dashboard)**  
Sign in with a local account. The content is specific to that account. This is the application route served by Vite. All screenshots in this folder are local.

**Review first:** [Before](before-1440.png) → [Light](light-1440.png) · [Dark](dark-1440.png) · [Phone](dark-390.png) · [Populated library with isolated test decks](test-covers-light.png)

The local review account has three projects and no finished presentations. It shows **Explore themes** below the projects. When a user has decks, **Recent presentations** moves above the projects and shows actual first slides. The two states use the same component and route.

**Live limitation:** the local server reports `ai.configured: false` for OpenAI. A planning request returned HTTP 503 `SERVICE_UNAVAILABLE`. Upload, processing, project management and the brief work. The dashboard explains the limitation above the fields, preserves saved sources and disables submission. Planning with a configured live provider remains unverified. A separate test using the repository's isolated provider verified planning, rendering and PowerPoint download.

## Screenshots

The links below open full-resolution PNGs. Dashboard screenshots include content below the initial viewport. Device sizes are CSS pixels in Chromium.

| Viewport | Light | Dark |
| --- | --- | --- |
| 1440 × 900 | [Desktop](light-1440.png) | [Desktop](dark-1440.png) |
| 1280 × 800 | [Laptop](light-1280.png) | [Laptop](dark-1280.png) |
| 1024 × 768 | [Compact desktop](light-1024.png) | [Compact desktop](dark-1024.png) |
| 768 × 1024 | [Tablet](light-768.png) | [Tablet](dark-768.png) |
| 390 × 844 | [Phone](light-390.png) | [Phone](dark-390.png) |
| 320 × 720 | [Narrow phone](light-320.png) | [Narrow phone](dark-320.png) |

| What to inspect | Evidence |
| --- | --- |
| Previous dashboard | [Desktop](before-1440.png) · [Phone](before-390.png) · Empty: [desktop](before-empty-1440.png), [phone](before-empty-390.png) |
| Navigation and library | [Collapsed](collapsed.png) · [Drawer](mobile-menu.png) · [Search](search.png) · [Project actions](project-menu.png) · [Empty presentations](empty-presentations.png) |
| Starting from files | [Phone picker](mobile-create.png) · [Selected files](selected-files.png) · [Upload in progress](progress.png) · [Processed](processed.png) · [Brief](planning.png) · [Phone brief](mobile-brief.png) |
| Feedback and recovery | [Keyboard focus](focus.png) · [Hover](hover.png) · [Loading](loading.png) · [Invalid file](format-error.png) · [Interrupted upload](upload-error.png) · [Network retry](network-error.png) |
| Design choices | [Compare two themes](compare-themes.png) · [Search themes on a phone](mobile-theme.png) |
| Isolated fixture account only | [Empty](test-empty.png) · [Light covers](test-covers-light.png) · [Dark covers](test-covers-dark.png) · [Phone covers](test-covers-phone.png) · [List](test-presentations-list.png) · [Same slide in editor](test-editor.png) |
| Typography outside the dashboard | Homepage [desktop](homepage-1440.png) / [phone](homepage-390.png) · Login [desktop](login-1440.png) / [phone](login-390.png) · Registration [desktop](register-1440.png) / [phone](register-390.png) · Recovery [desktop](not-found-1440.png) / [phone](not-found-390.png) · [Project workspace](project.png) |

The loading and network-error images use controlled request delays or failures in the browser. The upload retry reached the live local API; the temporary **Delivery review** project was removed after verification. The `test-` images use disposable Stage E/H fixtures with the actual frontend at port 5173. Those presentations were never added to the live account.

## Design decisions and critique

| Before | Change | Why it matters |
| --- | --- | --- |
| A large violet illustration and welcome message occupied most of the first section. The main action created a project. | The first section accepts files directly, alongside shortcuts to existing sources and themes. The small document illustration echoes the homepage's fanned sheets. | A user can start from the material they have. Project creation is part of upload when needed. |
| Recent work was tied to the latest project. Users had to identify decks by text. | The library gathers presentations across projects, with a 16:9 first-slide preview, title, project, status, date and available actions. | People can recognize a deck visually and open it in the editor. A missing preview still leaves a working link. |
| Small rail icons concealed navigation, and the narrow project table dropped the date. | A labeled sidebar collapses by choice, and a phone drawer leaves search, creation and account access in reach. Compact project rows retain dates and status. | Users can reach the same destinations at every tested width. |
| Project-only search made resuming work harder. | Ctrl/⌘ K focuses search. Each library has sorting, status filters and grid/list controls. Back restores the search, filters and focused result. | The user can compare decks without rebuilding a search. Search text stays out of URLs. |

**File workflow.** Drop files or open the keyboard-accessible picker. Choose a new or existing project, remove individual selections, upload, check processing and continue to the brief. Recently uploaded, processed files are preselected. The planning form keeps its source selection, audience, objective, slide count and design choices. The gallery exposes all 14 themes, five slide roles and comparisons of up to three themes. Selection follows server capabilities.

The live server advertised PDF, DOCX, XLSX, CSV, PPTX, TXT, PNG, JPG, JPEG and WEBP; 20 MB per file, 10 files per upload and 200 per project. The UI checks format, size, empty files, count and available capacity. A failed transfer retains both the selection and the created project. Capacity was tested with a smaller browser-only limit.

**Visual review.** Fixed the clipped upload artwork, narrow search placeholder, heading tracking, search-field contrast, mobile drawer alignment after desktop collapse, keyboard return, and accessible names for upload, account and library controls. The phone brief originally hid the provider notice below the action row; it now appears above the document list. On phones, fields use 16px text and the main icon and dialog controls have 44px hit areas. Long names truncate in dense views; full titles remain on the underlying links. The phone brief scrolls vertically.

**Library tradeoff.** The existing API returns presentation plans through project detail. The client starts with 12 projects, uses three workers, caches settled results for the current dashboard visit and polls active work. A failed project can be retried independently. Project search covers the project list; presentation search and sorting cover loaded projects. For a larger account, use **Load presentations from … more projects** to include older projects. The 15-project test observed 12 initial detail requests, three more on demand and peak concurrency of three.

## Visual system

The homepage supplied the mark, type hierarchy and file-to-deck motif. The workspace uses scoped `[data-dashboard]` colors. These are the computed production values from [the browser check](production.json).

| Role | Light | Dark |
| --- | --- | --- |
| Background | `#F7F7F5` | `#0D0D0D` |
| Surface | `#FFFFFF` | `#181818` |
| Primary text | `#0D0D0D` | `#F7F7F5` |
| Secondary text | `#646464` | `#A1A1A1` |
| Borders | `#E5E5E5` | `#303030` |

System mode responds to OS changes. The local appearance and navigation preferences survive reloads. Error and success colors remain semantic. The sidebar, controls and empty states are neutral so the full-color thumbnails are easy to compare.

### Typography

| Global token | Face and local asset | Reason |
| --- | --- | --- |
| `--font-display` | Bricolage Grotesque, 131,548 bytes | Distinctive shapes for page and section headings. Its width and optical-size axes allow text fitting without changing the homepage composition. |
| `--font-sans` | Geist, 29,400 bytes | Clear at the smaller sizes used for controls, form labels, titles and supporting text. |
| `--font-mono` | Geist Mono, 23,128 bytes | Consistent widths for shortcuts, file sizes, counters, slide numbers and technical labels. |

One self-hosted variable WOFF2 per family, `font-display: swap`, system fallbacks. [Axis inspection](font-axes.json) verified weight 200–800, width 75–100 and optical size 12–96 for Bricolage; weight 100–900 for both Geist families. SIL OFL 1.1: [Bricolage](../../client/src/assets/fonts/Bricolage-OFL.txt) · [Geist](../../client/src/assets/fonts/Geist-OFL.txt). The earlier serif comparison in `typography.png` is historical; the application screenshots show the selected system.

The same tokens style the homepage, opener, authentication, recovery, project and editor interfaces. The Google button retains its brand face. Slide content uses the editor's own layout, picture assets, theme resolver and font definitions. [Six sampled covers](test-covers.json) retained identical backgrounds and text families across dashboard appearances, including Manrope, Space Grotesk, Inter, Bodoni Moda, Source Serif 4 and IBM Plex Mono. The selected cover also matched the editor background. Export code and presentation themes were not edited.

## Research and tools

The three supplied reference images informed the persistent navigation, top-level creation area and thumbnail-first library. SlideForge's source-document workflow determined the actions and content order.

| Reference | Applied lesson |
| --- | --- |
| [Linear search](https://linear.app/docs/search) | Keep navigation compact, separate current location from recent work and make search keyboard-accessible. |
| [Pitch creation](https://help.pitch.com/en/articles/14844265-create-a-new-presentation) and [folders](https://help.pitch.com/en/articles/3678628-organize-presentations-with-folders) | Put creation at the top, show visual deck previews and keep source projects easy to open. |
| [Figma file browser](https://help.figma.com/hc/sections/13166486919191) | Separate files from their containers; keep view controls, filters and item actions close to the results. |
| [Vercel Geist](https://vercel.com/geist/introduction) | Use contrast, spacing, text weights and mode-aware controls to distinguish hierarchy. |
| [Gamma dashboard](https://help.gamma.app/en/articles/11016390-introduction-to-the-gamma-dashboard) | Let users begin from Home, pick up recent work, or explore a theme without leaving the dashboard. |

- **Hallmark:** used the homepage as the design reference and ran the local authenticated render check. Fixed search contrast. [Final findings](hallmark.json): zero failures, two warnings and six review prompts. The warnings concerned 84 visible words and two sections. Retained compact spacing, 24px section headings and the large drop target because this workspace needs to expose files and actions in the first viewport.
- **Taste Skill 2.6.0:** inspected variable-font axes and applied the workspace review to hierarchy, keyboard return, errors and phone fit. Its local inspection flagged development payload weight; this led to lazy loading and a separate production measurement.
- **Unslop:** reviewed the old hero, redundant labels, badges, empty states and focus visibility, then compared desktop and mobile captures. Removed ornamental dashboard content and reserved prominent color for the user's work.
- **Hairline UI MCP:** reviewed the MIT `drop-zone` and `search-input` behavior, including keyboard invocation, readable file rows, error placement, progress and shortcut spacing. Adapted these patterns to the existing controls without adding a registry or styling dependency.
- **Astryx MCP and CLI 0.7.34:** used search, `DropdownMenu` component guidance, keyboard/focus and responsive documentation, and `typography/typography-best-practices`. Applied menu arrow navigation, focus return, semantic headings and shared text roles.
- **21st.dev MCP:** [Sidebar](https://21st.dev/@wensity/components/sidebar), [Project Card](https://21st.dev/@ravikatiyar162/components/project-card), [File Upload](https://21st.dev/@ephraimduncan/components/file-upload-1), [Command Search Input](https://21st.dev/@pedro21062014/components/command-search-input), [Skeleton Swap](https://21st.dev/@ddoemonn/components/skeleton-swap) and [Typography](https://21st.dev/@bysages/components/typography) informed collapse behavior, metadata, selection, shortcut hints, loading and type roles. Free source access reached its two-unlock limit. Used available previews and generic control checks; no paid unlocks. Remote checks used generic examples only. Private source, credentials and authenticated captures stayed local.

## Verification

**Workspace and rendering.** VS Code's open folder, OpenCode's root and the Vite executable resolve to `C:\Users\Welcome\Downloads\SlideForge`. `git worktree list --porcelain` reported one worktree, branch `main`, HEAD `3d578ee45501bc3ae425c7a2967d346d4abf75c2`. The earlier isolated design artifacts were outside the `/dashboard` import path. The running app uses `App.jsx` → `ProtectedRoute` → `AppLayout` → `DashboardPage.jsx`. [Vite HMR](hmr.json) received the saved route and layout changes. [A cache-disabled reload](states.json) showed one dashboard root, zero old hero elements, all three shared fonts, the dashboard modules, no landing assets and no controlling service worker.

| Check | Result |
| --- | --- |
| `npm.cmd run build` in `client/` | Passed, 775 modules. Vite reported 10.24 kB gzip for dashboard JS and 5.23 kB for dashboard CSS, excluding shared dependencies. |
| `npm.cmd run test:homepage` | 17/17. The font assertion now checks for the shared Geist asset. |
| `npm.cmd run test:auth-ui` | 8/8, including Google connection and keyboard focus restoration. |
| `npm.cmd run test:quality` | 16/16 across quality workspace, fixes, critique and refinement. |
| `npm.cmd run test:stage-h` | 2/2 version-history tests. |
| `npm.cmd run test:stage-j` | 1/1 release regression, including design rendering, a 60-slide editor/export case and theme switching. |
| [Viewport matrix](matrix.json) | 37 checks passed. Six widths × two themes, no document overflow, no reported control overflow, expected fonts and no unexpected browser errors. |
| [Live workflow](flows.json) | 25 checks passed. Includes project creation/deletion, keyboard menus, search, filters, Back, theme selection, source processing and mobile navigation. |
| [Additional states](states.json) | 14 checks passed. Includes cache, system mode, upload validation, retry, capacity, mobile notice placement and homepage text bounds at all six widths. |
| [Isolated creation and export](test-covers.json) | Passed. Uploaded a document, planned with the test provider, rendered a deck through the API and downloaded a 147,793-byte `.pptx` from the dashboard. Also verified six covers, editor navigation, Back to a focused search result, list filtering, deletion and pagination. |

**Accessibility:** 29 axe scans across the four recorded runs (12 + 7 + 5 + 5) returned zero violations in the tested WCAG A/AA rule sets. Some screens were scanned again after refinements. Keyboard checks covered Tab, Enter, Escape, arrow navigation, search and focus restoration. Tested reduced motion and ordinary motion. These checks used local Chromium, including touch/phone emulation; physical devices, other browser engines and a screen-reader walkthrough were not verified.

**Performance:** the local development inspection went from approximately 9.4 MB to 6.5 MB after deferring the theme registry and associated validation dependencies. [Production asset accounting](production.json) used the built Vite files in a single Chromium tab on `/dashboard` with the existing API. For the three-project account, initial static assets totaled **395,440 bytes**: 144,564 JS, 16,059 CSS, 631 HTML, 184,076 WOFF2 and 50,110 WebP. Text sizes use local gzip estimates; binary sizes use file bytes. Totals exclude API data, headers, and assets needed when decks or additional tools open. The initial request set excluded the planning form, full gallery, slide renderer and homepage. Local development first contentful paint ranged from 148 to 212 ms across the six page loads; these are local observations, not deployed performance measurements.

## Change inventory

Paths below are relative to `client/` and identify this pass. The worktree also contains pre-existing edits and untracked files, so the entire `git status` listing is not an inventory of this redesign.

| Files | Purpose |
| --- | --- |
| `src/pages/DashboardPage.jsx`, `src/layouts/AppLayout.jsx`, `src/components/auth/AccountAvatar.jsx` | Route composition, navigation, appearance, history, keyboard search, shared account control and accessible naming. |
| `src/components/dashboard/Controls.jsx`, `Creation.jsx`, `Library.jsx`, `useLibrary.js`, `SlideCover.jsx`, `ThemePicker.jsx`, `dashboard.css` | Dashboard-specific controls, dialogs, upload flow, presentation and project libraries, batched reads, preview rendering, theme choices and responsive styling. |
| `src/components/files/UploadDropzone.jsx`, `src/components/planning/PlanningForm.jsx` | Optional dashboard prompt, picker formats, initial sources/theme and dashboard-only handling when planning is unavailable. |
| `src/index.css`, `src/studio.css` | Shared faces and tokens, authentication, source workspace and recovery typography; removed unused legacy dashboard selectors. |
| `src/assets/fonts/bricolage-grotesque-latin.woff2`, `geist-latin.woff2`, `geist-mono-latin.woff2`, `Bricolage-OFL.txt`, `Geist-OFL.txt` | Local variable fonts and licenses. |
| `src/components/landing/landing.css`, `workflow.css`, `deckRibbon.css`, `faq.css`, `opener.css`, `LandingOpener.jsx`, `DeckRelay.jsx` | Homepage font roles, heading fit, font readiness and canvas typography. |
| `src/components/presentation/workspace.css`, `design.css` | Editor interface headings, labels and counters. |
| `test/homepage.test.mjs` | Shared-font regression expectation. |

No backend, schema, OAuth protocol, AI provider, quality engine, history, export or design engine changes were made in this pass. No commit, push or deployment. Further modernization and Phase 9 are paused for visual approval.
