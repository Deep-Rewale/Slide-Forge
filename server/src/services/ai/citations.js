import sourceReferenceService from '../sourceReferenceService.js';

/**
 * Citation handling — the trust boundary between what the model claims and
 * what the documents actually contain.
 *
 * The digest hands the model a *catalog* of citations it is allowed to use
 * (`{ fileId, refKey }` pairs). The model can still hallucinate, so after
 * every AI response we verify each citation against that catalog:
 *
 *   - resolvable   → enriched into a full reference (format, locator,
 *                    human label, file name) that survives into the plan
 *   - unresolvable → dropped; the claim it backed is marked uncertain
 *                    (recorded in analysis.uncertainties, or flagged in the
 *                    slide's speaker notes)
 *
 * A fabricated reference therefore can never reach a stored plan.
 */

/** Canonical machine key for a source reference, e.g. `pdf:p3`, `xlsx:Q1!B4`. */
export function refKey(reference) {
  if (!reference || typeof reference !== 'object') return '';
  switch (reference.format) {
    case 'pdf':
      return `pdf:p${reference.page}`;
    case 'docx':
      return `docx:p${reference.paragraphIndex}`;
    case 'xlsx':
      return `xlsx:${reference.sheet}!${reference.cell}`;
    case 'pptx':
      return reference.elementIndex == null
        ? `pptx:s${reference.slide}`
        : `pptx:s${reference.slide}e${reference.elementIndex}`;
    case 'image': {
      const region = reference.textRegion;
      return region
        ? `image:${region.x},${region.y},${region.width},${region.height}`
        : 'image:whole';
    }
    case 'csv':
      return `csv:r${reference.row}`;
    case 'txt':
      return `txt:l${reference.line}`;
    default:
      return '';
  }
}

/** `fileId::refKey` — the key every catalog and citation is stored under. */
export function catalogKey(fileId, key) {
  return `${fileId}::${key}`;
}

/**
 * Build the citation catalog for one file from the references its digest
 * actually emitted. Entries keep everything needed to reconstruct a full,
 * client-facing reference later.
 */
export function buildFileCatalog({ fileId, fileName, references }) {
  const catalog = new Map();
  for (const reference of references) {
    const key = refKey(reference);
    if (!key) continue;
    const id = catalogKey(fileId, key);
    if (catalog.has(id)) continue;
    catalog.set(id, {
      fileId,
      fileName,
      refKey: key,
      format: reference.format,
      label: sourceReferenceService.describe(reference),
      ...reference,
    });
  }
  return catalog;
}

/** Merge several catalogs (one per file) into a single lookup. */
export function mergeCatalogs(catalogs) {
  const merged = new Map();
  for (const catalog of catalogs) {
    for (const [key, entry] of catalog) merged.set(key, entry);
  }
  return merged;
}

/**
 * Verify a model-produced citation list against the catalog.
 * @returns {{ resolved: object[], dropped: string[] }} full references for
 *          known citations, plus the catalog keys the model invented.
 */
export function verifyCitations(citations, catalog) {
  const resolved = [];
  const dropped = [];
  const seen = new Set();

  for (const citation of citations || []) {
    if (!citation || typeof citation !== 'object') continue;
    const key = catalogKey(citation.fileId, citation.refKey);
    const entry = catalog.get(key);
    if (!entry) {
      dropped.push(key);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    resolved.push({ ...entry });
  }

  return { resolved, dropped };
}

/**
 * Verify + enrich every citation in an analysis, in place. Dropped
 * citations become uncertainty entries so the planning stage is told which
 * claims could not be traced back to a source.
 */
export function verifyAnalysisCitations(analysis, catalog) {
  if (!analysis || typeof analysis !== 'object') return analysis;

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

  const dropped = new Set();

  for (const listName of claimLists) {
    for (const item of analysis[listName] || []) {
      const { resolved, dropped: missed } = verifyCitations(
        item.sourceReferences,
        catalog,
      );
      item.sourceReferences = resolved;
      for (const key of missed) dropped.add(key);
    }
  }

  for (const key of dropped) {
    analysis.uncertainties.push({
      note: `Citation ${key} could not be found in the source documents and was discarded.`,
      sourceReferences: [],
    });
  }

  return analysis;
}

/**
 * Verify + enrich every slide citation in a plan (returns a new plan; the
 * input is not mutated). Slides that lost citations get an explicit
 * "uncertain" marker appended to their speaker notes.
 */
export function resolvePlanCitations(plan, catalog) {
  const droppedTotal = [];
  const slides = (plan.slides || []).map((slide) => {
    const { resolved, dropped } = verifyCitations(slide.sourceReferences, catalog);
    const speakerNotes = dropped.length
      ? `${slide.speakerNotes ? `${slide.speakerNotes}\n` : ''}` +
        `[Uncertain: ${dropped.length} claim(s) on this slide could not be traced to a source and were left uncited.]`
      : slide.speakerNotes;
    droppedTotal.push(...dropped);
    return { ...slide, sourceReferences: resolved, speakerNotes };
  });

  return { plan: { ...plan, slides }, dropped: droppedTotal };
}

/** Unique `{fileId, refKey}` entries across a whole plan (for the record). */
export function collectPlanReferences(plan) {
  const seen = new Set();
  const references = [];
  for (const slide of plan.slides || []) {
    for (const reference of slide.sourceReferences || []) {
      const key = catalogKey(reference.fileId, reference.refKey);
      if (seen.has(key)) continue;
      seen.add(key);
      references.push(reference);
    }
  }
  return references;
}

/**
 * Compact view of the catalog for prompt embedding: just what the model
 * needs to cite correctly (ids, keys, labels) — never bulk payload.
 * Bounded so a large document cannot blow up the prompt.
 */
export function catalogForPrompt(catalog, limit = 300) {
  const entries = [];
  for (const entry of catalog.values()) {
    if (entries.length >= limit) break;
    entries.push({
      fileId: entry.fileId,
      fileName: entry.fileName,
      refKey: entry.refKey,
      label: entry.label,
    });
  }
  return entries;
}

export default {
  refKey,
  catalogKey,
  buildFileCatalog,
  mergeCatalogs,
  verifyCitations,
  verifyAnalysisCitations,
  resolvePlanCitations,
  collectPlanReferences,
  catalogForPrompt,
};
