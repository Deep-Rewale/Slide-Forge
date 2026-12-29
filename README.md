# SlideForge

> **Anything in. Presentation out.**

SlideForge is a file-to-presentation transformation platform. Upload PDFs, documents, spreadsheets,
PPTX, text files or images — SlideForge parses them, normalizes the content, plans a deck with AI and
generates a fully **editable** PowerPoint file, with every important claim traced back to its source.

The approved **Phases 1–5** include the MERN foundation, authentication,
project management, the landing page and the dashboard, the full **file pipeline** — upload,
validation, magic-byte verification, storage, per-format parsing, normalization and the document
inspector — and **AI content understanding & presentation planning**: every selected document is
analyzed into a structured IR (facts, metrics, trends, comparisons, conclusions, uncertainties),
and a Zod-validated **PresentationPlan** is produced where each slide cites the exact source
reference behind its claims. The presentation workspace previews and edits that same plan
before the existing renderer produces an authenticated PowerPoint download.

**Phase 6** adds production configuration, MongoDB-backed background jobs, private local or
S3-compatible storage, provider limits, and operational probes. Local verification is documented
in the [Phase 6 audit](docs/PHASE_6_AUDIT.md); live account and deployment checks are pending.

**Phase 7** adds the Quality inspector, reviewed fixes, advisory AI critique, approved headline
refinement, checkpoint history, and revision-safe export. See the [completion report](docs/PHASE_7_COMPLETION.md)
for local verification and the remaining production checks.

---

## Tech stack

| Layer     | Choices                                                                  |
| --------- | ------------------------------------------------------------------------ |
| Frontend  | React 19, Vite, Tailwind CSS 4, React Router 7, Axios, Framer Motion     |
| Backend   | Node.js, Express 5, Mongoose, Zod, Helmet, express-rate-limit, Multer     |
| Database  | MongoDB                                                                  |
| Auth      | JWT stored in an HTTP-only cookie, bcrypt password hashing               |
| Parsing   | unpdf (PDF), Mammoth (DOCX), ExcelJS (XLSX), JSZip + fast-xml-parser (PPTX), tesseract.js (OCR) |
| AI        | Provider abstraction (`AI_PROVIDER` = `openai` \| `gemini` \| `mock`), keys in env, Zod-validated structured output |
| Output    | PPTX generation via PptxGenJS (Phase 4)                                |

---

## Repository layout

```
SlideForge/
├── client/                      # React SPA (Vite)
│   ├── index.html
│   ├── vite.config.js           # Tailwind plugin, @ alias, /api proxy
│   └── src/
│       ├── components/
│       │   ├── ui/              # Button, Input, Card, Badge, Alert, Spinner…
│       │   ├── files/           # UploadDropzone, FileRow, DocumentInspector
│       │   ├── planning/        # PlanningForm, PresentationCard, PlanOutline
│       │   ├── landing/         # Hero, HowItWorks, Features, Faq…
│       │   ├── marketing/       # Navbar, Footer
│       │   └── routing/         # ProtectedRoute, ScrollToTop
│       ├── context/             # AuthContext (session state)
│       ├── hooks/               # useAsync, useAuth, useDocumentTitle
│       ├── layouts/             # MarketingLayout, AuthLayout, AppLayout
│       ├── pages/               # Landing, Login, Register, Dashboard, Project, 404
│       ├── services/            # api.js (Axios) + domain services (files, projects, presentations…)
│       └── utils/               # fileKind, fileStatus, slideType, formatBytes helpers
└── server/                      # Express API (ESM)
    ├── scripts/
    │   ├── dev-db.mjs           # API against a throwaway in-memory MongoDB
    │   ├── make-fixtures.mjs    # regenerates the real test fixtures
    │   ├── manual-qa.ps1        # curl-based manual QA of the planning workflow
    │   └── smoke.mjs            # end-to-end smoke test (in-memory MongoDB)
    ├── storage/                 # runtime storage (git-ignored): uploads, tmp, processed, generated
    ├── test/fixtures/           # real sample.pdf/.docx/.xlsx/.csv/.pptx/.txt/.png
    └── src/
        ├── config/              # env.js, db.js, constants.js
        ├── controllers/         # HTTP request handling only
        ├── middleware/          # auth, validation, upload (Multer), rate limits, errors
        ├── models/              # User, Project, UploadedFile, DocumentContent, Presentation…
        ├── routes/              # route wiring → controllers
        ├── services/            # business logic: fileService, presentationService,
        │                        #   normalizationService, sourceReferenceService, ocrService…
        │   ├── parsers/         # one file per parser + a lazy-loading registry
        │   └── ai/              # Phase 3: aiProvider, aiService, documentDigest, citations,
        │       ├── providers/   #   openaiProvider, geminiProvider, mockProvider (test double)
        │       ├── prompts/     #   versioned prompt builders (documentAnalysis, presentationPlanning)
        │       └── schemas/     #   Zod schemas: documentAnalysis, presentationPlan
        └── utils/               # ApiError, asyncHandler, logger, filename, fileSignature…
```

**Layering rule:** `routes → controllers → services → models`. Route files contain no business
logic; controllers contain no persistence logic; services contain no HTTP concerns.

---

## Getting started

### Prerequisites

- Node.js 22 or later
- MongoDB — a local instance on `mongodb://127.0.0.1:27017`, or a MongoDB Atlas URI

> **No MongoDB? Two options that need no install:**
>
> ```bash
> npm run dev:db          # runs the API against a throwaway in-memory MongoDB
> cd server && npm run smoke   # runs the end-to-end test suite the same way
> ```
>
> `dev:db` gives you a fully working app (register, login, projects) whose data vanishes on stop.
> Both download a `mongod` binary once (~780 MB) — see **Troubleshooting** if that download fails.

### Install

```bash
npm run install:all        # installs root, server and client dependencies
```

### Configure

```bash
cp server/.env.example server/.env
```

Then edit `server/.env` (see the table below). In development, if `JWT_SECRET` is left empty the
server generates an ephemeral one at boot (sessions reset on restart) — a real value is **required**
in production.

### Run

```bash
npm run dev                # API (:5000) + Vite dev server (:5173) together
npm run dev:db             # same, but with an in-memory MongoDB (no install needed)
```

Open <http://localhost:5173>. The Vite dev server proxies `/api` to the backend, so cookies are
same-origin and no CORS configuration is needed in development.

With the default local MongoDB URI, `npm run dev` and `npm run dev:server` reuse a reachable
MongoDB on port `27017`. If it is stopped and the bundled database exists, they start it and
wait for it before starting the API. The bundled process listens only on `127.0.0.1`, stays
running independently of the API, and keeps its data in `server/.mongodb/data`. Remote and
custom MongoDB URIs are managed separately.

If you have the bundled executable and want to create a **new** persistent local database,
run `node server/scripts/ensure-local-mongo.mjs --init` once from the repository root. If you
already have a database in a different data directory, start that instance instead.

Individually:

```bash
npm run dev:server         # API with --watch
npm run dev:client         # Vite only
npm run build              # production build of the SPA → client/dist
npm run start              # run the API (serves client/dist in production)
```

---

## Environment variables

### `server/.env`

| Variable            | Required | Default                              | Purpose                                          |
| ------------------- | -------- | ------------------------------------ | ------------------------------------------------ |
| `NODE_ENV`          | no       | `development`                        | `production` enables CSP, static SPA serving…    |
| `PORT`              | no       | `5000`                               | API port                                         |
| `LOG_LEVEL`         | no       | `info`                               | `error` \| `warn` \| `info` \| `debug`           |
| `MONGODB_URI`       | prod: yes | `mongodb://127.0.0.1:27017/slideforge` | Persistent MongoDB/Atlas URI with explicit database |
| `CORS_ORIGIN`       | prod: yes | `http://localhost:5173` (dev)       | Exact allowed browser origins; HTTPS in production |
| `TRUST_PROXY`       | no       | empty                                | Exact trusted reverse proxy IPs, comma-separated |
| `JWT_SECRET`        | prod: yes | ephemeral in development           | Token signing secret (≥ 32 chars)                |
| `JWT_EXPIRES_IN`    | no       | `7d`                                 | Session lifetime (`30s`, `15m`, `12h`, `7d`…)    |
| `COOKIE_SECURE`     | no       | `true` in production                 | Set only when serving over HTTPS                 |
| `AI_PROVIDER`       | no       | `openai`                             | `openai` \| `gemini` \| `mock` (test double)      |
| `AI_MODEL`          | no       | provider default                     | Override with a compatible model (`gpt-4o-mini`, `gemini-2.5-flash`…) |
| `AI_TIMEOUT_MS`     | no       | `60000`                              | Per-provider request timeout                      |
| `AI_API_KEY`        | for live AI | —                                 | Selected provider's server-only credential       |
| `MAX_FILE_SIZE_BYTES` | no     | `20971520` (20 MB)                   | Per-file upload limit (413 above it)             |
| `MAX_FILES_PER_UPLOAD` | no   | `10`                                 | Files accepted in one multipart request          |
| `UPLOAD_STORAGE_PATH` | prod: yes | `server/storage`                   | Private local storage or S3 staging directory |
| `STORAGE_PROVIDER` | no | `local` | `local` or `s3`; see [storage settings](docs/STORAGE.md) |
| `OCR_PROVIDER`      | no       | `tesseract`                          | OCR provider; `none` disables image text extraction |

If the configured database is temporarily unreachable, `/api/health/ready` and data routes return
503. Production also checks that required indexes are present. See the [deployment guide](docs/DEPLOYMENT.md).

### `client/.env`

| Variable           | Required | Default | Purpose                              |
| ------------------ | -------- | ------- | ------------------------------------ |
| `VITE_API_BASE_URL` | no      | `/api`  | API base URL; only change if proxied elsewhere |

**No secret ever reaches the client.** Only `VITE_*` variables are compiled into the bundle.

---

## API

All responses use one envelope:

```jsonc
// success
{ "success": true, "data": { /* payload */ } }

// failure
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "email", "message": "…" }] } }
```

| Method   | Route                          | Auth | Description                              |
| -------- | ------------------------------ | ---- | ---------------------------------------- |
| `GET`    | `/api/health`                  | no   | Client capabilities, uptime, provider configuration and upload limits |
| `GET`    | `/api/health/live`             | no   | Liveness probe |
| `GET`    | `/api/health/ready`            | no   | MongoDB and storage readiness; 503 on dependency failure |
| `POST`   | `/api/auth/register`           | no   | Create account, sets HTTP-only cookie    |
| `POST`   | `/api/auth/login`              | no   | Sign in, sets HTTP-only cookie           |
| `POST`   | `/api/auth/logout`             | no   | Clears the session cookie                |
| `GET`    | `/api/auth/me`                 | yes  | Current session user                     |
| `GET`    | `/api/projects`                | yes  | List the caller's projects               |
| `POST`   | `/api/projects`                | yes  | Create project                           |
| `GET`    | `/api/projects/:id`            | yes  | Fetch one project + its presentation outlines (owner only) |
| `DELETE` | `/api/projects/:id`            | yes  | Delete project (owner only)              |
| `POST`   | `/api/projects/:id/files/upload` | yes | Multipart upload (multiple files), returns immediately while parsing runs async |
| `GET`    | `/api/projects/:id/files`      | yes  | List the project's files with status     |
| `POST`   | `/api/projects/:id/presentation-plan` | yes | Start AI planning (202; runs in the background, poll the presentation) |
| `GET`    | `/api/presentations/:presentationId` | yes | One presentation: plan, analysis, AI metadata (owner only) |
| `POST`   | `/api/presentations/:presentationId/regenerate` | yes | Re-run planning (202)          |
| `PATCH`  | `/api/presentations/:presentationId` | yes | Update the brief or save a versioned plan and theme |
| `DELETE` | `/api/presentations/:presentationId` | yes | Delete presentation (owner only)         |
| `POST`   | `/api/presentations/:presentationId/quality/analyze` | yes | Queue deterministic quality analysis (202; 200 when a current report already exists) |
| `GET`    | `/api/presentations/:presentationId/quality` | yes | Quality state + report when current (owner only) |
| `GET`    | `/api/presentations/:presentationId/quality/status` | yes | Quality state without the report payload (cheap poll) |
| `GET`    | `/api/files/:fileId`           | yes  | One file record (owner only)             |
| `GET`    | `/api/files/:fileId/status`    | yes  | Processing status poll                   |
| `GET`    | `/api/files/:fileId/content`   | yes  | Extracted document (preview-capped) for the inspector |
| `DELETE` | `/api/files/:fileId`           | yes  | Delete file + stored bytes + content     |
| `POST`   | `/api/files/:fileId/reprocess` | yes  | Re-run the parser for this file          |

Error codes: `VALIDATION_ERROR`, `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
`CONFLICT`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `UNPROCESSABLE_ENTITY`, `RATE_LIMITED`,
`SERVICE_UNAVAILABLE`, `INTERNAL_ERROR`.

Uploads answer `413` above `MAX_FILE_SIZE_BYTES`, `415` for an extension/MIME mismatch or content
that fails magic-byte verification, `400` for empty files or too many files, and `422` when a
validated upload cannot be stored. Ownership failures are always `404`, never `403`.

Quality analysis runs in the background on the shared durable-job queue: `POST …/quality/analyze`
deduplicates to one job per presentation (a changed plan version or source revision retargets the
waiting job), `GET …/quality` reports `queued | processing | current | stale | failed | not_analyzed`
and returns the report only while current, and failures carry fixed user-safe messages. See
[`docs/QUALITY_ENGINE.md`](docs/QUALITY_ENGINE.md) for the full lifecycle.

Credential endpoints are rate-limited (25 attempts / 15 min) and return the same message for unknown
emails and wrong passwords to prevent account enumeration.

---

## File pipeline

**Supported inputs** — PDF, DOCX, XLSX, CSV, PPTX, TXT, PNG, JPG/JPEG, WEBP (GIF and executables
are rejected).

```
multipart upload
  → multer stages to storage/tmp under a generated name (original name never touches disk)
  → verify: non-empty, extension + MIME allowlist, magic bytes (PDF/PNG/JPEG/WEBP/ZIP, no MZ/ELF…)
  → SHA-256 checksum, move to storage/uploads/<uuid>.<ext>, MongoDB record created
  → response 201 { files: [...] } — parsing runs async
  → parser registry picks one parser per kind → normalized document → DocumentContent
  → status: uploaded → processing → processed | failed (boot recovery clears stuck "processing")
```

| Kind   | Parser                                  | Extracts                                              |
| ------ | --------------------------------------- | ----------------------------------------------------- |
| `pdf`  | `unpdf` (positioned text items)         | text blocks, font-size headings, sections, page refs  |
| `docx` | `mammoth` + `node-html-parser`          | headings, bullets, paragraphs, tables, embedded images|
| `xlsx` | `exceljs`                               | sheets, cells, formulas-as-values, row summaries      |
| `csv`  | hand-written                           | one table + row summaries                             |
| `pptx` | `jszip` + `fast-xml-parser`             | one section per slide, shapes in order, tables, images|
| `txt`  | hand-written                           | line-tagged text blocks                               |
| image` | header bytes + `tesseract.js` OCR       | dimensions, OCR text + confidence, text regions       |

Every normalized element carries a **source reference** — `{page}` (PDF), `{paragraphIndex}` (DOCX),
`{sheet, cell}` (XLSX), `{slide, elementIndex}` (PPTX), `{row}` (CSV), `{line}` (TXT),
`{textRegion:{x,y,width,height}}` (images) — which the inspector renders as chips like `Page 1`.
OCR runs behind the `OCRProvider` abstraction (`OCR_PROVIDER`); when no provider is available the
file fails with a clear processing error instead of faking success.

**Storage layout:** `uploads/` stores original bytes under generated keys, `generated/` stores
exports, and `tmp/` holds local staging files. Local storage and a private S3-compatible bucket
share the same key format. See [storage operations](docs/STORAGE.md).

Limits: `MAX_FILE_SIZE_BYTES` per file, `MAX_FILES_PER_UPLOAD` per request, 200 files per project,
and extraction caps (`EXTRACTION_LIMITS`) plus preview caps on `/files/:id/content` keep payloads
bounded. Upload and processing events log identifiers and counts without filenames or extracted content.

---

## AI planning (Phase 3)

**Pipeline** — `POST /api/projects/:id/presentation-plan` validates everything up-front (files owned
+ `processed`, non-empty content, ≤ 10 files, slide count 3–30, AI configured, context within caps —
a rejected request creates **no record**), then returns `202` and runs the AI in the background:

```
selected documents
  → documentDigest: bounded, line-aligned text digest (per-call cap 48 K chars,
    per-request cap 192 K chars / 12 analysis units — 422 beyond)
    every emitted line is prefixed [fileId::refKey] and a citation catalog is built
  → document-analysis prompt(s) → Zod documentAnalysis (v1.0.0)
    → merged across units, every citation verified against that unit's catalog
  → presentation-planning prompt → Zod presentationPlan (v1.0.0)
    → citations re-verified: resolvable → enriched full references,
      unresolvable → dropped + marked uncertain (never stored as fact)
  → normalize (sequential slide numbers) → save → status: planned
  ↘ any failure after validation → status: failed + user-safe processingError, plan stays null
```

**Providers** — `AI_PROVIDER=openai|gemini|mock` selects an isolated provider module; `AI_MODEL`
overrides the model, and `AI_API_KEY` is server-only. A missing
key or unknown provider answers `503` before any record is created. `mock` is a deterministic test
double driven by control tokens (`[mock:malformed]`, `[mock:fail-once]`…) — the smoke suite runs
entirely on it. Real-provider tests are separately gated; see [AI providers](docs/AI_PROVIDERS.md).

**Output** — the stored `PresentationPlan` is `{title, subtitle, objective, audience,
estimatedSlideCount, themeHints, slides[]}` where each slide carries a `type` from the controlled
15-value enum (`title, agenda, section, executive-summary, text, comparison, metric, chart, table,
timeline, process, quote, image, conclusion, appendix`), key points, visual/chart/table
recommendations, **source references** and speaker notes. Invalid AI output is retried up to 3 times
with the validation problems attached, then fails cleanly — a malformed plan is never saved.

**Traceability** — references are `{fileId, refKey}` pairs copied from the catalog we supplied;
the service resolves them to full, human-labelled references (`Page 3`, `Paragraph 12`,
`Sheet "Revenue" · B4`, `Row 2`, `Line 4`, …) with format-specific locators (1-based pages/rows/
lines, 0-based DOCX paragraph indexes, A1 cells). Fabricated references can never survive into a
stored plan — they are dropped and the affected slide is flagged `Uncertain` in its speaker notes.

**Cost controls** — auth + ownership on every route (404, never 403), only `processed` files reach
the AI, per-request file/slide/context caps, a dedicated account planning limit (20 per 15 minutes
in production, 100 in development), prompt-version + schema-version recorded on each plan, and the source content
is treated as **data, not instructions** (no injection-proofing is claimed).

---

## Editable PowerPoint generation (Phase 4)

On the project page, open a planned presentation and select **Generate PowerPoint**. The
request queues generation and the card updates as it runs. When the deck is ready, the card
shows its slide count, theme, file size, generation date and any warnings. Use **Download
PowerPoint** to get the editable `.pptx` or **Remove PowerPoint** to return to the planned state.

**Pipeline:** validated `PresentationPlan` → deterministic 16:9 layout and theme → PptxGenJS
4.0.1 → OOXML validation → private storage → authenticated download. The background job in
`server/src/services/presentation/renderPresentationService.js` uses stored normalized source
documents and resolves image assets from uploaded files. The renderer in
`server/src/services/presentation/pptx/` performs no AI calls, network requests, or document parsing.
`pptxRenderer.js` dispatches slide types, `pptxLayoutEngine.js` reserves slide regions and safe margins,
`pptxTheme.js` controls the visual palette and fonts, `pptxHelpers.js` handles fitting,
`pptxData.js` selects source data, and `elements/` writes native text, shapes, lines, tables, charts
and image objects. `pptxValidation.js` checks ZIP integrity, required parts, slide counts, slide,
chart and notes XML, embedded workbook counts, title metadata and path leaks. The database records
the validated deck’s size, slide count, theme, renderer version, date and generation outcome.

- **Slide types:** title, agenda, section, executive summary, text, comparison, metric, chart,
  table, timeline, process, quote, image, conclusion and appendix. An unknown layout renders
  as text with a warning.
- **Charts:** vertical columns (the Phase 3 `bar` recommendation), horizontal bar, line, pie,
  doughnut, area and scatter. Horizontal bar and doughnut are renderer options outside the
  Phase 3 AI vocabulary. Charts carry editable embedded XLSX data. Empty cells remain blank;
  scatter requires sourced X and Y numbers, and unusable chart data falls back to insights.
- **Themes:** Professional, Minimal and Dark. The presentation’s existing visual style selects
  the theme. Unsupported fonts in custom renderer themes fall back to Arial.
- **Citations and notes:** compact `Source:` / `Sources:` footers show verified filenames and
  location labels; full citations remain in the stored plan. PptxGenJS writes speaker notes
  into `ppt/notesSlides/` via `addNotes`.

All routes below require a session and presentation ownership. Foreign presentation IDs
return `404`; a missing or invalid plan prevents generation. A repeat request while the
deck is generating or already generated returns `409`.

| Method | Path | Result |
| --- | --- | --- |
| POST | `/api/presentations/:id/generate` | `202`; starts background rendering |
| GET | `/api/presentations/:id/status` | `queued`, `generating`, `generated` or `failed`, plus generation details |
| GET | `/api/presentations/:id/download` | PPTX attachment with a sanitized filename |
| DELETE | `/api/presentations/:id/generated-file` | Removes the deck and returns the presentation to `planned` |

Exports use private `generated/<presentationId>-<attemptId>.pptx` keys; legacy keys remain readable.
Re-planning or deleting a presentation clears the artifact reference and attempts object deletion.
The durable queue retries interrupted jobs within its retry budget.

Optional server environment variables:

| Variable | Default |
| --- | ---: |
| `MAX_SLIDES_PER_PRESENTATION` | 60 |
| `MAX_TABLE_ROWS_PER_SLIDE` | 18 |
| `MAX_TABLE_COLUMNS_PER_SLIDE` | 10 |
| `MAX_IMAGES_PER_SLIDE` | 4 (the image layout uses one slot) |
| `MAX_GENERATION_FILE_SIZE` | 41943040 bytes |

Non-fatal warnings carry `{ code, slideNumber, message }`. Text fitting can report
`TEXT_OVERFLOW` or `CONTENT_REDUCED`. Tables can report `TABLE_TRUNCATED` or `TABLE_SPLIT`
when the slide shows only the leading rows or columns. Other warnings are `MISSING_IMAGE`,
`MISSING_CHART_DATA`, `UNSUPPORTED_CONTENT`, `FONT_FALLBACK` and `MISSING_SOURCE_REFERENCE`.
Fatal generation or validation errors leave the existing plan available for retry.

**Known limits:** Layout uses estimated font metrics, so spacing and font substitutions may
vary across viewers. Images stay raster assets. Chart and table data come from stored source
grids and are bounded for readability. An in-process queue sends one deck at a time to a
worker thread for rendering and validation; the queue does not survive a restart. Verification
inspects Office-compatible OOXML files. The Phase 4 browser test deck also passed a desktop
PowerPoint open, edit, save and reopen check for slide text, table cells and a chart title.
Google Slides and LibreOffice were not tested.

## Presentation workspace (Phase 5)

Open a presentation from its project to edit it at `/presentations/:presentationId`. The project
page remains the overview. The workspace has a thumbnail rail, a live 16:9 slide, an inspector,
and a toolbar for layout, theme, sources, notes, regeneration and zoom. At narrower widths the
rail becomes a slide selector and the inspector can be opened or closed from the toolbar.

**Preview and editing.** React holds the existing `PresentationPlan` and the selected Phase 4 theme.
The preview uses the renderer’s geometry, palette, text fitting and citation footer helpers.
It renders HTML, SVG, and owned raster assets; it does not render or embed a PPTX. The active
slide loads only the needed visual asset. Thumbnail previews are lightweight and do not fetch
charts, tables, or images individually.

- **Slides:** Add a starter layout or a blank title-and-content slide. Select, duplicate, delete,
  or move slides up and down. Numbers stay sequential. The last slide cannot be removed.
- **Content and layout:** Edit title, subtitle, body, bullets, metric labels and values, and
  speaker notes in the inspector. Select a visible text box to move it by dragging or with arrow
  keys. The inspector can set text alignment, dimensions and position as percentages of the slide.
  Position changes are bounded by safe margins, and the renderer uses the same coordinates.
  Switching layouts keeps content and overrides; a layout may hide fields it doesn’t display.
- **Themes:** Professional, Minimal and Dark use the existing export themes. The saved theme is
  the presentation’s `visualStyle`.
- **Charts and tables:** Initial chart and table previews come from the same normalized source grids
  used by the renderer. Charts support column, bar, line, pie, doughnut, area and scatter; edit
  the chart’s title, category labels, series names and values. Values entered by the user are
  manual edits, not extracted facts. Chart edits require a verified numeric source grid.
  Edit table headers and cells, and add or remove rows within the editor and renderer limits.
- **Sources and notes:** The source panel lists verified filenames and their page, row, cell or
  other location labels. Locations are read-only. Notes are visible in the inspector and export
  to PowerPoint’s notes pane.

**Save and history.** Typing updates the browser immediately. Autosave waits 1.1 seconds after the
last edit and serializes requests; **Save** flushes pending edits. Failed saves leave the draft in
memory and can be retried. Navigation warns while the draft is dirty. Undo and redo cover up to
60 changes during the workspace session; typing in the same field is grouped until focus leaves.
Version checks reject saves from an older tab rather than overwriting a newer plan.

**Revise one slide.** The existing AI provider receives the selected slide, relevant normalized
source excerpts, verified citations, and an optional instruction. Its replacement prose is validated,
and citations are checked before the suggestion returns. The workspace applies it to one slide only;
layout and visual overrides stay in place, and Undo restores the previous slide. A failed AI request
does not change the plan.

**Export.** Export first saves pending edits, asks the Phase 4 worker to build the saved revision,
and downloads the result. A matching existing export downloads directly. Updating the plan or theme
advances `planVersion`; the old file is marked outdated and refused by the download route until the new
version is generated. The link-copy action gives a private workspace URL and grants no access.

| Method | Endpoint | Request / result |
| --- | --- | --- |
| PATCH | `/api/presentations/:id` | `{ presentationPlan?, theme?, planVersion }`; version required for editor edits |
| POST | `/api/presentations/:id/slide-assets` | `{ kind, sourceReferences?, chartType? }`; returns the scoped preview asset |
| POST | `/api/presentations/:id/slides/:slideNumber/regenerate` | `{ instruction?, planVersion }`; returns a slide suggestion |
| POST | `/api/presentations/:id/generate` | Optional `{ planVersion }` precondition |
| GET | `/api/presentations/:id/download` | Optional `?planVersion=` precondition; stale files return `409` |

**Keyboard:** Ctrl/Cmd+S saves; Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z redoes. Use sidebar arrows
to navigate slides, canvas arrows to move a selected text box (Shift for a larger step),
Escape to clear selection, and Delete to remove a slide or clear selected optional text when not typing.
Zoom and Fit change the browser view only.

**Limits:** Preview and export can differ in font metrics, wrapping and chart rendering. Layout
controls use the available plan fields; they do not expose arbitrary drawing tools, freeform grids,
per-element font styling or collaboration. On small screens the inspector is collapsible; desktop is
better suited to complex grid edits. Undo history is session-local, and conflicting edits are not merged.

## Testing

```bash
cd server
npm run fixtures   # optional: regenerate the real sample files in test/fixtures
npm run smoke
npm run verify:pptx # write and structurally inspect example decks in test/output
```

The smoke test starts an in-memory MongoDB, boots the real app on an ephemeral port and asserts
**422 checks**, including the original 224 — 36 for Phase 1 (health, validation envelopes, registration, HTTP-only cookies,
session probing, login failures, project CRUD, malformed ids, cross-user ownership scoping with 404
never 403, logout, throttling), 89 for Phase 2, all against **real fixture files** (no parser
mocks): upload success/rejections, magic-byte verification, size/count limits, all seven parsers'
normalized output, source references per format, OCR, status transitions (including corrupt files
never sticking in `processing`), reprocess, delete and content preview caps — and 99 for Phase 3
(only at the provider boundary, via the `mock` double): provider selection and missing-key 503s,
brief/file/slide-count validation guards, unprocessed and empty-content rejection, oversized-context
422, a realistic four-file plan (docx + xlsx + csv + txt) with sequential slides, controlled slide
types, verified source references in all four formats, prompt/schema/attempt metadata, no secrets or
paths in any payload, malformed / schema-violating / empty / provider-failure runs ending `failed`
with `plan: null`, retry-and-recover, failed → planned transitions, ownership 404s/401s and
regenerate/PATCH/delete. Phase 4 adds 158 checks for generation, ownership, download, file removal,
native PPTX elements, warnings and XML/ZIP validation. Phase 5 adds 40 checks for workspace authorization,
preview data, edit validation and persistence, revision conflicts, single-slide AI revisions and edited
PPTX export. The script exits non-zero on any failure.

A curl-based manual QA script exercises the same workflow outside the suite:

```powershell
# terminal 1 — API with the mock provider on :4123
cd server
$env:MONGOMS_SYSTEM_BINARY='...\server\.mongodb\bin\mongod.exe'
$env:AI_PROVIDER='mock'; $env:AI_MODEL='manual-qa-model'; $env:PORT='4123'
npm run dev:db

# terminal 2 — 41-check planning workflow against the real fixtures
powershell -ExecutionPolicy Bypass -File scripts\manual-qa.ps1
```

Fixtures are generated by `server/scripts/make-fixtures.mjs` (`npm run fixtures`): a 2-page PDF, a
DOCX with headings/lists/tables/images, an XLSX with two sheets, a CSV, a 3-slide PPTX, a TXT and a
PNG that OCR reads back as `SLIDE FORGE`.

---

## Security notes

- Passwords hashed with bcrypt (cost 12); hashes use `select: false`.
- JWT lives in an HTTP-only, SameSite=Lax cookie — never accessible to JavaScript.
- Helmet security headers, strict CORS allow-list with credentials, request body size limits.
- Zod validation on every request body and route parameter.
- Global + credential-specific rate limiting; centralized error handling that never leaks stacks in
  production; ownership scoping so users can only ever touch their own records.
- Filenames, storage paths and path-traversal defenses: originals are sanitized, stored under
  generated `<uuid>.<ext>` names (the original name exists only in MongoDB), uploads are staged
  outside the final directory and every file is verified by magic bytes before it is accepted.
- Ownership scoping on files too — 404 (never 403) for anything you do not own.

---

## Status — Phases 1–5 complete

Phase 6 verification and production procedures:
[audit](docs/PHASE_6_AUDIT.md) · [security](docs/SECURITY.md) ·
[deployment](docs/DEPLOYMENT.md) · [storage](docs/STORAGE.md) ·
[AI providers](docs/AI_PROVIDERS.md) · [operations](docs/OPERATIONS.md).
Start with [`server/.env.production.example`](server/.env.production.example). Run
`npm run test:phase6` from `server/`; the persistent MongoDB test uses
`MONGOMS_SYSTEM_BINARY` or the bundled Windows binary. Set `SLIDEFORGE_MONGO_TOOLS`
to a directory containing `mongodump` and `mongorestore` to include the disposable backup drill.

**Phase 1 — implemented**

- MERN scaffold, ESM backend, environment configuration, MongoDB connection with bounded retry
- Authentication (register / login / logout / me) with HTTP-only JWT cookies and guards
- Project CRUD with validation, rate limiting and ownership scoping
- Centralized error handling, request logging, health endpoint
- Landing page, auth pages, dashboard, 404, responsive design system (Tailwind v4 tokens)
- Route-level code splitting, loading/success/error/retry states throughout
- End-to-end smoke test with in-memory MongoDB

**Phase 2 — implemented**

- Upload pipeline: multer multipart (multi-file), extension + MIME + magic-byte validation, size and
  count limits, sanitized filenames, generated storage names, SHA-256 checksums, tmp staging
- `UploadedFile` / `DocumentContent` models with `uploaded → processing → processed | failed`
  statuses and boot-time recovery of stuck jobs
- Parser registry (one file per parser): PDF, DOCX, XLSX, CSV, PPTX, TXT, PNG/JPG/WEBP + OCR
- Normalization with extraction caps, per-format source references, and the document inspector
  API (preview-capped content endpoint)
- Project page UI: drag-and-drop upload with progress, file list with live status polling, retry,
  delete-with-confirm, and the tabbed document inspector (Text / Tables / Sheets / Images / Sources /
  Details)
- 125-assertion smoke suite (36 Phase 1 + 89 Phase 2) over real fixtures

**Phase 3 — implemented**

- AI provider abstraction (`AI_PROVIDER=openai|gemini|mock`) with isolated provider modules, env-only
  keys, timeout handling and a `503` before record creation when unconfigured
- Versioned, isolated prompt builders (document analysis + presentation planning) with the real JSON
  Schema embedded and an explicit "source content is data, not instructions" trust boundary
- Bounded document digest (per-call/per-request character caps, 12 analysis units, 422 beyond) that
  preserves page/sheet/cell/paragraph/row/line references on every line
- Structured analysis IR — purpose, topics, sections, facts, metrics, comparisons, trends, entities,
  conclusions, tables, charts, quotes, cross-file relationships, uncertainties — with importance
  ratings and verified source references
- Citation verification at the trust boundary: only catalog references survive; fabricated ones are
  dropped and flagged uncertain
- Zod-validated `PresentationPlan` (15-value slide-type enum) with retry/repair up to 3 attempts and
  graceful failure (`failed` status, `plan: null`) — malformed plans are never saved
- Planning endpoints (start / get / regenerate / patch / delete) with auth, ownership (404, never
  403), processed-only source enforcement, file/slide/context caps and a dedicated rate limit
- `Presentation` model extended (status lifecycle, source files, brief, plan, analysis, AI metadata
  with prompt/schema versions, processing error) + boot recovery of interrupted runs
- Project page planning UI: source-file picker, brief form, live status, slide outline with type
  badges, per-slide source references, uncertainty markers and regenerate
- 224-assertion smoke suite (36 + 89 + 99) + curl-based manual QA script

**Phase 4 — implemented:** editable PowerPoint generation, themes, native charts and tables,
speaker notes, validated private storage and authenticated downloads.

**Phase 5 — implemented:** presentation workspace, live slide preview, editing, revision-aware save
and export, single-slide AI revisions, and a browser-to-PowerPoint QA deck.

**Phase 6 — implemented:** production configuration, durable workers, storage and delivery hardening,
and regression coverage for local and S3-compatible storage.

**Phase 7 — Stages A–I implemented and locally verified; review pending:** [architecture audit](docs/PHASE_7_AUDIT.md),
[deterministic analysis, durable jobs and Quality inspector](docs/QUALITY_ENGINE.md),
[previewed, confirmed automatic layout fixes](docs/PHASE_7_STAGE_E.md),
[opt-in advisory AI critique](docs/PHASE_7_STAGE_F.md),
[previewed, confirmed AI headline refinement](docs/PHASE_7_STAGE_G.md), and
[checkpoint history and revision-safe export](docs/PHASE_7_STAGE_H.md).
See [Phase 7 completion and remaining production checks](docs/PHASE_7_COMPLETION.md).

**Phase 8 — Advanced Presentation Design and Theme Engine:** Stages A–C are approved. [Stage D](docs/PHASE_8_STAGE_D.md)
implements eleven opt-in premium systems. The [editable review decks and comparisons](artifacts/phase-8-stage-d/README.md)
are ready for visual review. See the [Phase 8 roadmap](docs/PHASE_8_ROADMAP.md).

**Phase 9 — Native PowerPoint Animations and Transitions (planned):** investigate and implement
supported native PPTX transitions, object animations, timing sequences, animation presets,
and editor animation controls.

**Phase 10 — Final Integration and Production Verification (planned).**

---

## Troubleshooting

| Symptom                                                        | Cause / fix                                                                       |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `/api/health` shows `"status": "degraded"`                     | MongoDB is unreachable — start it or fix `MONGODB_URI`                            |
| Data routes return `503 SERVICE_UNAVAILABLE`                   | Same as above; the API keeps retrying in the background                           |
| `smoke` / `dev:db` fails with a `DownloadError`                | The 780 MB mongod download was interrupted. Resume it with curl (`-C -`) from `https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.2.6.zip`, or point at an existing binary:<br>`MONGOMS_SYSTEM_BINARY="C:\path\to\mongod.exe" npm run smoke` |
| `EADDRINUSE :::5000`                                           | Another process holds the API port — stop it or change `PORT`                     |
| Sessions reset on every restart                                | `JWT_SECRET` is unset in development — set it in `server/.env`                    |
| Vite proxy errors on `/api`                                    | API not running — `npm run dev:server`                                            |
| Image files fail with "could not be read" / OCR error          | tesseract.js could not fetch its worker/language data — set `OCR_PROVIDER=none` to accept images without text extraction, or allow the one-time download |
| Upload returns `415 Unsupported Media Type`                    | Extension and MIME disagree, or the content is not really PDF/ZIP/image (magic-byte check) |
| Upload returns `413 Payload Too Large`                         | File exceeds `MAX_FILE_SIZE_BYTES` (default 20 MB)                                |
| Files stuck in `processing` after a crash                      | Cleared automatically at boot (marked `failed` with a retry hint)                 |
