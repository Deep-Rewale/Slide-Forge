# AI providers

Set `AI_PROVIDER=openai` or `AI_PROVIDER=gemini`, `AI_MODEL`, `AI_API_KEY`, and `AI_TIMEOUT_MS` in the server environment. `OPENAI_API_KEY` and `GEMINI_API_KEY` remain development-compatible fallbacks when `AI_API_KEY` is unset. `mock` is for local QA only.

| Provider | Default model | Contract |
| --- | --- | --- |
| OpenAI | `gpt-4o-mini` | [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create), bearer authorization, JSON object mode, `max_completion_tokens`, `finish_reason`, `usage` |
| Gemini | `gemini-2.5-flash` | [`generateContent`](https://ai.google.dev/api/generate-content), `x-goog-api-key`, JSON response MIME type, `maxOutputTokens`, candidate finish reason, `usageMetadata` |

Choose a model available to your account that supports this contract and the required context/output size. The adapters request JSON; application Zod schemas enforce structure. Citation validation checks supplied file/reference pairs, not the accuracy of model claims. The defaults are contract choices and have not been verified against a live account. Model lifecycle and rate limits are account/provider dependent.

The application allows at most 96 KiB of UTF-8 text per live prompt as a conservative context proxy, requests at most 16,384 output tokens, and reads at most 256 KiB per response. Model-specific tokenization and provider limits still apply. One retry is allowed for explicit HTTP 502/503/504 only, subject to the same request deadline. Connection failures, timeouts, credential errors, and HTTP 429 do not trigger transport retries. An HTTP 429 is surfaced as temporary quota/rate unavailability. Separately, a schema-invalid JSON completion can be repaired twice. Full planning is capped at four minutes; synchronous slide revision stops on disconnect or after two minutes. Accepted background jobs continue independently of the initiating HTTP connection. Usage metadata is persisted for successful planning, including validated provider counters from repair completions; it is not a billing ledger and does not count every ambiguous or failed request.

From `server/`, run `npm run test:ai:integration -- openai` and `npm run test:ai:integration -- gemini`. Each prints `SKIP` by default. To authorize a billable request, set `SLIDEFORGE_LIVE_AI_TEST=1` and inject the **selected** provider’s `AI_API_KEY` and compatible `AI_MODEL` before each run. The probe sends one synthetic request with retries disabled and reports model, elapsed time, JSON parsing, `PresentationPlan` Zod validation, and usage presence. It does not log raw response bodies. The default local suite exercises credentials, malformed responses, quota, retries, bounds and cancellation with simulated provider responses.

Configure spend limits and alerts at the provider. Per-account request throttles are in-memory and do not replace deployment-wide cost controls. Before enabling the product with real documents, decide whether uploads may be sent to the chosen provider and review retention, processing region, and data-processing terms.
