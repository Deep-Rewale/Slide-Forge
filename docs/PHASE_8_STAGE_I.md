# Phase 8 Stage I — Theme gallery and design controls

Stage I is implemented and verified locally. The [review package](../artifacts/phase-8-stage-i/README.md) includes the desktop and mobile gallery, the Design panel and review dialog, five editable PowerPoint files, and 23 matched browser/PowerPoint slide renders.

## Gallery and creation

- The gallery includes Boardroom, Obsidian Systems, Venture, Dispatch, Data Intelligence, Studio Pop, Research Folio, Cinematic, Swiss Grid, Atelier, and Campaign Signal alongside Professional, Minimal and Dark. Each has a description, presentation categories, and five actual SlideForge renders: cover, text, evidence, image and conclusion. Search, collection and category filters, and comparison of up to three themes use the same preview role across cards.
- Premium gallery images use the existing Stage D.1 browser captures at the corresponding published theme versions. The standard images were rendered with the production-built editor, real source objects, and the three standard palettes. All 70 previews are local 560 × 315 WebP files. The gallery never uses private deck assets as thumbnails.
- **Standard design** saves the chosen legacy palette and uses Stage H’s baseline path. **Automatic AI design** supplies the brief and eligible choices to Stage H; **Manual theme** supplies a preferred approved premium pin to its deterministic path. Spacious/compact preferences influence fit and spacing where eligible; image-led composition considers compatible pictures from cited sources, while content-led composition favors narrative frames. A preference does not override semantic type, fit or source requirements.

## Editing and compatibility

- The Design panel shows the selected slide's theme/version and the current layout. It offers server-filtered layouts for the selected slide, deck-wide theme switches, portable Office fonts, neutral accents, and compact or spacious flow spacing where supported. The existing private picture editor supplies fit, crop and focal-point controls. Stage H recommendations and deterministic mode remain accessible.
- Premium typography uses the published fallback pairs; neutral accents use approved theme ink/secondary colors with text contrast checks. Flow spacing changes the gaps between flow items without changing the type floors. These settings use the existing portable font pin and a separate versioned customization record. They do not alter registry definitions, chart palettes, source pictures, or canonical slide data. Browser and native export consume the same resolved scene.
- The manual worker validates the requested versioned layout, constrained geometry, visible text and citations, readability, logical element IDs, embedded chart/table data, asset revisions, normalized crop, and authored relationships. It fails the whole theme switch when any slide cannot retain these properties. The same saved revision, source state and proposal hash are checked again for preview and acceptance. Rejection leaves the saved deck and export current. Acceptance writes the before-design checkpoint and a new revision, schedules Quality, and marks a prior export stale. Undo/redo restores the exact saved plan and theme; restored checkpoints clear obsolete reviews by revision.
- Older C/D layouts and already saved mixed-theme decks remain readable. Incompatible legacy layouts, export-derived evidence, protected crops, or manual placements can block a premium conversion. Standard palettes do not strip premium pins. Unsupported density controls are hidden. Font installation can affect appearance across Office environments; the portable option uses the theme's approved Office fallbacks. Premium writes continue to require `SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES=1`.

## Verified results

- Production-built client, Express and standalone test MongoDB: all 70 thumbnails served, keyboard open/close and focus return, 390 px mobile gallery, search/filter/compare, standard switch, manually selected premium theme, mock AI design, private picture controls, layout/variation preview, rejection, acceptance, exact undo/redo, persistence, checkpoint restoration, and five API-generated downloads.
- Desktop PowerPoint **16.0.20326.20468** opened and played all five presentations (23 slides). Across the checked premium scenes, the Office script verified two native chart workbooks, two tables, four pictures and four directed connectors. It edited and reopened disposable copies and verified the applied font faces and color values in native PowerPoint text. It reported zero text-bound outliers. [Office manifest](../artifacts/phase-8-stage-i/office.json).
- Server Phase 6/7: **16/16** and **111/111**. Smoke: **422/422**. PPTX package verification: **144/144**. Server Stages C–I: **8/8, 18/18, 6/6, 6/6, 3/3, 4/4, 4/4**. Browser Quality: **16/16**; history: **2/2**; homepage: **17/17**; Phase 8 C/D/H/I workflows, both Phase 7 production-preview workflows, and the production build passed.

### Local performance

Windows, Node 22.24.0, local mock provider and Chromium. Timings include browser interaction and polling where applicable. Manual review makes no provider calls. Measured RSS is for the Node test process, excluding Chromium, MongoDB and Office. [Measurements](../artifacts/phase-8-stage-i/measurements.json).

| Operation | Observed time |
| --- | ---: |
| Gallery open through first decoded thumbnail | 77 ms |
| Four-slide planning, preferred / automatic mock | 203 / 195 ms |
| Review ready, one-slide layout / variation | 869 / 839 ms |
| Review ready, five-slide evidence theme switch | 972 ms |
| 60-slide theme switch, preview / acceptance | 589 / 189 ms |
| Five example PPTX exports, including download | 749–1,094 ms |

Gallery images total **668,898 bytes**, loaded on demand; the largest is **15,302 bytes**. The 60-slide switch used a **64-byte request**, a **33,897-byte preview plan**, and **33,777 bytes** of checkpoint plan data. The run peaked at **388 MiB** Node RSS. The existing 60-slide editor limit, 512 KiB checkpoint cap, 1 MiB JSON cap and 40 MiB PPTX cap remain in effect.

## Reproduction and remaining gates

- Server: `npm run test:stage-i` in `server/`. Client: `npm run build` then `npm run test:stage-i-design` in `client/`. Set `SLIDEFORGE_STAGE_I_REVIEW=../artifacts/phase-8-stage-i` for captures and exports. The browser harness starts its own isolated MongoDB and Express API. On non-Windows systems provide `MONGOMS_SYSTEM_BINARY`.
- Desktop: run `artifacts/phase-8-stage-e/review-office.ps1 -Profiles stage-i -Root artifacts/phase-8-stage-i -VerifyEdits` with PowerPoint and Excel installed.
- Real OpenAI/Gemini verification remains pending because authorized credentials were unavailable. The measurements use a local mock or the deterministic path. Office for Mac and PowerPoint for the web were not measured. Detailed visual approval stays in Stage J. Stage J and Phase 9 were not started; no commit, push, or deployment was made.
