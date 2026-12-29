import ApiError from '../../utils/ApiError.js';
import logger from '../../utils/logger.js';
import { PLANNING_LIMITS } from '../../config/constants.js';
import { createProvider, getAiStatus } from './aiProvider.js';
import documentAnalysisSchema from './schemas/documentAnalysisSchema.js';
import presentationPlanSchema from './schemas/presentationPlanSchema.js';
import {
  buildDocumentAnalysisPrompt,
  DOCUMENT_ANALYSIS_PROMPT_VERSION,
} from './prompts/documentAnalysisPrompt.js';
import {
  buildPresentationPlanningPrompt,
  PRESENTATION_PLANNING_PROMPT_VERSION,
} from './prompts/presentationPlanningPrompt.js';
import {
  verifyAnalysisCitations,
  catalogForPrompt,
  catalogKey,
} from './citations.js';

/**
 * AI service — provider-agnostic structured completion.
 *
 * Every AI call goes through `completeStructured`:
 *   1. call the selected provider
 *   2. parse the JSON out of the response (tolerates markdown fences)
 *   3. validate against the Zod schema
 *   4. on failure, re-request with the validation problems attached
 *   5. after `maxAttempts`, fail with a clean 422 — never store bad output
 *
 * Provider transport errors are NOT retried here (they already carry a
 * user-safe 503 message from the provider module).
 */
export { getAiStatus, DOCUMENT_ANALYSIS_PROMPT_VERSION, PRESENTATION_PLANNING_PROMPT_VERSION };

/** Pull the outermost JSON object out of a model response. */
function parseJson(raw) {
  let text = String(raw ?? '').trim();
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fenced) text = fenced[1].trim();

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new Error('response contained no JSON object');
  }
  return JSON.parse(text.slice(start, end + 1));
}

export async function completeStructured({
  provider,
  system,
  user,
  schema,
  label,
  signal,
  maxAttempts = PLANNING_LIMITS.maxAttemptsPerCall,
  maxOutputTokens,
  maxResponseBytes = Infinity,
  guardPrompt,
}) {
  let attemptUser = user;
  let lastProblem = '';
  const usage = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (signal?.aborted) throw ApiError.serviceUnavailable('The AI operation was canceled or exceeded its deadline.');
    // Provider/transport failures propagate immediately as ApiError.
    guardPrompt?.(system, attemptUser);
    const completion = await provider.complete({ system, user: attemptUser, signal, maxOutputTokens });
    if (completion?.usage) usage.push(completion.usage);
    const raw = typeof completion === 'string' ? completion : completion?.text;

    try {
      if (Buffer.byteLength(String(raw ?? '')) > maxResponseBytes) throw new RangeError();
      const parsed = parseJson(raw);
      const result = schema.safeParse(parsed);
      if (result.success) {
        if (attempt > 1) {
          logger.info(`AI ${label} succeeded on attempt ${attempt} after repair.`);
        }
        return { data: result.data, attempts: attempt, usage };
      }
      lastProblem = result.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.code}`)
        .join('; ');
    } catch (error) {
      lastProblem = error instanceof RangeError ? 'response exceeds its size limit'
        : error instanceof SyntaxError ? 'invalid JSON syntax' : 'response contained no JSON object';
    }

    logger.warn('ai.structured_response_rejected', { label, attempt });
    attemptUser =
      `${user}\n\nYour previous response was rejected: ${lastProblem}\n` +
      'Return ONLY the corrected JSON object, nothing else.';
  }

  throw ApiError.unprocessable(
    `The AI returned an invalid ${label} response after ${maxAttempts} attempts (${lastProblem}).`,
  );
}

/** Concatenate + dedupe analyses produced by several calls. */
function mergeAnalyses(analyses) {
  if (analyses.length === 1) return analyses[0];

  const listKeys = [
    'topics',
    'sections',
    'facts',
    'metrics',
    'comparisons',
    'trends',
    'entities',
    'conclusions',
    'uncertainties',
    'tables',
    'charts',
    'quotes',
    'crossFileRelationships',
  ];

  const merged = {};
  for (const key of listKeys) {
    const seen = new Set();
    merged[key] = [];
    for (const analysis of analyses) {
      for (const item of analysis[key] || []) {
        const fingerprint = JSON.stringify(item);
        if (seen.has(fingerprint)) continue;
        seen.add(fingerprint);
        merged[key].push(item);
      }
    }
  }

  const purposes = [
    ...new Set(analyses.map((analysis) => analysis.purpose).filter(Boolean)),
  ];
  merged.purpose = purposes.join(' ').slice(0, 1000) || 'Analyze the supplied source material.';
  return merged;
}

/**
 * Run document analysis over every digest unit and merge the results.
 * Each unit's citations are verified against that unit's own catalog.
 * @returns {{ analysis: object, attempts: number }}
 */
export async function analyzeSourceUnits({ units, brief, signal }) {
  const provider = createProvider();
  const analyses = [];
  let attempts = 0;
  const usage = [];

  for (const unit of units) {
    const { system, user } = buildDocumentAnalysisPrompt({
      brief,
      unitText: unit.text,
      catalog: unit.catalog,
    });
    const result = await completeStructured({
      provider,
      system,
      user,
      schema: documentAnalysisSchema,
      label: 'document analysis',
      signal,
    });
    attempts += result.attempts;
    usage.push(...result.usage);
    analyses.push(verifyAnalysisCitations(result.data, unit.catalog));
  }

  return { analysis: mergeAnalyses(analyses), attempts, usage };
}

/** Every verified citation in an analysis, labelled from the catalog. */
function citationsFromAnalysis(analysis, catalog) {
  const seen = new Set();
  const output = [];
  const claimLists = [
    'sections',
    'facts',
    'metrics',
    'comparisons',
    'trends',
    'entities',
    'conclusions',
    'tables',
    'charts',
    'quotes',
    'crossFileRelationships',
  ];

  for (const listName of claimLists) {
    for (const item of analysis[listName] || []) {
      for (const citation of item.sourceReferences || []) {
        const key = catalogKey(citation.fileId, citation.refKey);
        if (seen.has(key)) continue;
        seen.add(key);
        const entry = catalog.get(key);
        output.push({
          fileId: citation.fileId,
          fileName: entry?.fileName || '',
          refKey: citation.refKey,
          label: entry?.label || '',
        });
        if (output.length >= 200) return output;
      }
    }
  }
  return output;
}

/**
 * Produce a PresentationPlan from a verified analysis.
 * The returned value has passed the plan schema; citation resolution
 * (dropping anything untraceable) happens in the caller.
 * @returns {{ plan: object, attempts: number }}
 */
export async function createPlanFromAnalysis({ analysis, brief, catalog, signal }) {
  const provider = createProvider();

  const verified = citationsFromAnalysis(analysis, catalog);
  const citations = verified.length > 0 ? verified : catalogForPrompt(catalog);

  const { system, user } = buildPresentationPlanningPrompt({
    brief,
    analysis,
    citations,
  });
  const result = await completeStructured({
    provider,
    system,
    user,
    schema: presentationPlanSchema,
    label: 'presentation plan',
    signal,
  });

  return { plan: result.data, attempts: result.attempts, usage: result.usage };
}

export default {
  getAiStatus,
  analyzeSourceUnits,
  createPlanFromAnalysis,
};
