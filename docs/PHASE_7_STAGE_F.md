# Phase 7, Stage F — Advisory AI critique

Open **Quality → AI critique → Run AI Review** in a saved presentation. The review provides presentation-level and slide-level suggestions with evidence and uncertainty. Stage B–D deterministic findings remain the authority for measured issues; Stage E fixes still require their own preview and confirmation. AI review changes only its private job and report fields. It has no score, edit, rewrite, or apply action.

[Stage G](PHASE_7_STAGE_G.md) subsequently adds a separate proposal and approval workflow for eligible headline recommendations.

## Audit and rule count

The pre-implementation audit covered the [Phase 7 architecture](PHASE_7_AUDIT.md), [Stage E](PHASE_7_STAGE_E.md), the analyzer, registry and report validation, revision and source fences, durable leases, planning provider and structured completion pipeline, digests and citations, the canonical plan, editor saves and the Quality inspector. Baselines: Phase 7 **42/42** (including 12 Stage E fix tests), Phase 6 **16/16**, backend smoke **422/422**, editor/Quality **11/11**, homepage **17/17**.

The number **36** was an earlier documentation count. The 33 enumerable IDs in `QUALITY_RULES`, the rule ID enum derived from that registry by `qualityFindingSchema`, and the 33 rows in Stage E's classification match exactly. The registry has 4 content, 4 readability, 5 structure, 5 layout, 5 consistency, 9 data and 1 completeness rules. A rule can produce multiple findings (such as several overlapping pairs) without introducing new rule IDs. The available repository history starts before Phase 7 and does not contain a 36-rule registry. There is no evidence that Stage E removed, renamed or grouped three IDs. Stage F does not change the registry.

## What the AI reviews

| Category | Advisory topics |
| --- | --- |
| Content clarity | Unclear titles, ambiguous explanations, jargon, semantic repetition, weak takeaways |
| Narrative and structure | Flow, abrupt transitions, introduction, ordering, missing context, conclusion |
| Audience suitability | Complexity, tone, terminology and purpose fit, only with a specific declared audience |
| Visual communication | Density, hierarchy, layout suitability, relationship between visual and message, alternatives to dense text |
| Data communication | Chart choice, descriptions, insufficient explanation of values, potentially misleading framing, chart/table duplication |
| Source and evidence | Claims that may need support, unclear citation relationships, potential discrepancies in supplied excerpts |

`critiqueEngine.js` uses the saved slide order and numbers, declared brief, and current theme. It builds bounded packets containing selected titles, subtitles, body text, bullet samples, notes excerpts, structured layout measurements, chart counts and sampled values, and table dimensions, headers and a row sample. It shares chart/table resolution and geometry with the deterministic engine. It supplies applicable deterministic rule IDs as context and filters known overlaps and matching titles at the same location. Its output is normalized by topic, location, text and severity; a deck-level narrative issue supersedes local findings on the same topic, and at most two local observations on one narrative topic survive. An empty report is valid.

Source excerpts come from the existing document digest formatting and citation catalog. The worker only loads owner-scoped, processed normalized sources relevant to the packet or its visual summaries. At most two requested citation locations per slide are considered, and excerpts are sent only when those locations resolve in the current extraction. The provider uses short source and evidence aliases. Output cannot introduce an unsupplied reference; stored citations use the server's verified file and locator values. A verified location says where the cited material is, not that the AI inference is true. Possible source discrepancies require a supplied source locator. Source/evidence and potentially misleading data findings are displayed with **limited** confidence; explanations are opinions, not confirmed errors or replacement values.

## Provider, boundaries, and cost limits

The existing `createProvider` selects the configured OpenAI, Gemini or deterministic mock provider and model. `completeStructured` handles JSON extraction, Zod validation and one schema repair. The normal adapters retain their own timeouts, one retry for an explicit transient `502`/`503`/`504`, no retry for a quota or credential rejection, and sanitized errors.

The task is set in the system prompt. Source and slide text, notes, brief, and group summaries are serialized into the user message as a data record. No uploaded text is placed in system instructions. The completion request has no tool definitions, shell, database access, URL fetching, credentials in prompt text, or user-controlled model selection. The worker alone loads authorized source rows and writes a validated report. Strict schemas reject extra fields and invalid categories, scopes, slide IDs, evidence anchors and source aliases. Output checks also reject familiar phrasings that claim to have inspected a rendered slide. Advice is rendered as plain React text. Raw completion bodies, prompt bodies and traces are not stored or returned. A review may echo bounded excerpts from the presentation in its evidence.

| Limit | Value |
| --- | --- |
| Slides per saved deck | 60 |
| Full slide packets per completion | 12; at most five groups and one presentation synthesis |
| Synthesis input | Bounded outline of up to 60 slides and up to 10 short local observations; no full slide packets or source excerpts |
| Prompt size | 24,000 UTF-8 bytes including system text and repair; a conservative input-token proxy with extra headroom for provider framing |
| Output | Provider `maxOutputTokens`/`max_completion_tokens` set to 3,072; at most 12,000 UTF-8 bytes of completion text before JSON parsing |
| Source excerpts | Up to 2 per slide, at most 155 UTF-8 bytes each in a packet |
| Findings | 5 per structured response; 20 after normalization across the report |
| Calls | 6 logical completions per attempt at most, 12 structured submissions including repairs, up to 24 vendor HTTP calls including transport retries; up to 48 if one interrupted worker attempt is replayed |
| Time and request limit | 90-second AI deadline per worker attempt, subject to shorter configured provider timeout; 8 valid POST attempts per account per 15-minute limiter window per API process |

The limits bound application requests; model-specific token accounting and tariffs apply. The retry budget includes worst-case repair and transient responses. No background review is triggered by an edit, deterministic analysis or Stage E fix.

## Structured report and endpoints

The report stores the presentation ID and version, normalized source revision tuples, critique engine version, provider/model identifiers, timestamp, slide count, whether audience review was eligible, and findings. A finding includes server-generated `ai-…` ID, `origin: "ai"`, `autoFixable: false`, category, topic, `warning` or `info` severity, presentation or slide scope, slide number or `null`, title (100 characters), explanation (300), improvement (260), confidence, a server-derived recommendation type and up to three supporting evidence anchors. At most two verified source references can be attached. Neither input nor output contains update operations or editable instructions.

All endpoints are authenticated, owner-scoped, return the standard `{ success, data: { critique } }` JSON envelope on success, and use `Cache-Control: private, no-store`.

| Request (relative to `/api/presentations/:presentationId`) | Contract |
| --- | --- |
| `POST /quality/critique` | Body strictly `{ planVersion }`. Returns `202` when queued or already active, `200` if the same review is already current. Includes `deduplicated`. |
| `GET /quality/critique` | Returns lifecycle state, presentation ID/version, whether review is available, safe error information, source-busy flag and the report if current. |
| `GET /quality/critique/status` | Same lifecycle metadata with `report: null`. |

Lifecycle: `not_requested`, `queued`, `processing`, `current`, `stale`, `failed`, `unavailable`. Errors include `400` for invalid shape, `401` for missing session, `404` for absent or foreign decks, `409` for an obsolete revision or sources still processing, `422` for an unsupported saved deck, `429` for request rate and `503` for unavailable configuration. Provider failures after queueing appear as a safe failed-job state. Reads never launch work or return stale findings.

## Durability and freshness

`critiqueService.js` registers a separate indexed queue on the shared durable-work infrastructure. One drain runs at a time per API process; claims, attempt increments, lease recovery and replacement are fenced in MongoDB. The default lease is ten minutes, and there are two durable attempts total; uncommitted failures back off from fifteen seconds, while normal provider and schema failures settle immediately and can be retried explicitly. Each newly accepted request replaces the complete old lease and gets a new job ID.

The stored request identity binds the exact saved plan revision, declared brief, theme, normalized source IDs/revisions/timestamps, source processing states, Stage E's source epoch, current deterministic rule version, critique engine version and configured provider/model. The worker checks project ownership and the identity before reading source content, before making logical completions and again before commit. A compare-and-set checks ownership, current plan and brief, source epoch, job ID and claim token when saving the report and releasing the lease. An obsolete worker cannot publish into, fail, or clear a newer job. Normal source extraction publication/deletion fences the final write with the shared epoch; direct database edits bypassing application revision fields are outside that guarantee. A source change, accepted slide regeneration, any other versioned edit or Stage E fix makes the old report stale.

The editor guards the explicit request when its workspace is dirty, locked, or mismatched, keeps the deterministic controls independent, and uses the normal Quality polling and slide navigation. Stale or unsaved work hides the findings, including slide links. Focus/visibility refresh and periodic reads pick up changes in other workspaces or source revisions. Retry re-reads authoritative state before resubmitting after an uncertain request.

## Verification and known limitations

- `server/test/phase7-critique-engine.test.mjs` covers bounded multi-group inputs, original slide identities, empty/invalid/oversized output, JSON repair, invalid evidence and sources, injection as data, uncertainty, duplicate suppression, provider contracts, transport failures and unchanged plan data.
- `server/test/phase7-critique-api.test.mjs` covers authentication/ownership, strict POST, quotas, concurrent requests, stale plan/source/configuration identities, obsolete worker writes, expired-lease recovery/exhaustion, user retry, and Stage E compatibility using Express and MongoDB.
- `client/test/quality-critique.test.mjs` covers explicit opt-in, progress, results and filters, focus/navigation, unavailable/failed states and retry, stale results on edits, and independent deterministic fixes. Existing browser assertions remain intact.
- Live Chromium on the production build against real Express and standalone MongoDB with the deterministic test provider verified registration, real CSV upload and planning, independent deterministic Quality, opt-in review, results and navigation, source reprocessing and edit invalidation, no plan mutation from critique, and a downloaded six-slide PPTX.
- No authorized OpenAI or Gemini credentials were configured. Adapter tests exercise contract and error handling without real provider calls. The live mock proves the workflow, not real-provider critique quality.
- This is a sampled review of structured data. It cannot visually inspect a rendered slide, establish factual truth, exhaustively check large sources, or guarantee semantic deduplication or perfect resistance to misleading prose. Source-only changes in an already open tab are reflected at the next status refresh. PPTX verification was structural (OOXML), without opening files in PowerPoint.

Final verification: Phase 7 **69/69**, Stage E server tests **12/12** separately, Phase 6 **16/16**, backend smoke **422/422**, editor/Quality **14/14**, homepage **17/17** on the isolated rerun, PPTX verification **144/144**, and production build passed. The earlier homepage run intermittently timed out on the existing gallery pointer check; the homepage and its tests were unchanged.
