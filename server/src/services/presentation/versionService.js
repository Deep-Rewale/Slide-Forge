import { isDeepStrictEqual } from 'node:util';
import DocumentContent from '../../models/DocumentContent.js';
import Presentation from '../../models/Presentation.js';
import ApiError from '../../utils/ApiError.js';
import { VERSION_LIMITS } from '../../validators/versionSchemas.js';
import { editedPlanSchema } from '../../validators/planEditingSchemas.js';
import { requireOwnedPresentation } from '../presentationService.js';
import { buildFileCatalog, collectPlanReferences, verifyCitations, catalogKey } from '../ai/citations.js';
import { excerptPlanningSources } from '../ai/documentDigest.js';
import { currentVersion as revision, getSlideAssets, prepareEditedPlan } from './workspaceService.js';
import { pinnedVisualDescriptors, validatePictureChanges } from '../visualAssets/catalogService.js';
import { pinnedPictures } from './design/ownedPictures.js';
import { effectiveChartType } from './planEditing.js';
import { resolveTheme } from './pptx/pptxTheme.js';
import { renderPlanSchema } from './pptx/pptxRenderer.js';
import { deriveChartData, deriveTableData, gridCandidates, imageCandidatesFor, numericProfile } from './pptx/pptxData.js';
import { isEmbeddable, matchesImageType } from './pptx/elements/imageElement.js';
import { loadSourceDocuments } from './renderPresentationService.js';
import { qualityIdentityFor } from './quality/qualityService.js';
import { planSupportsUndo, saveReviewedQualityChange } from './quality/qualityRevisionEdit.js';
import { buildCheckpoint, checkpointFingerprint, checkpointIndex, checkpointWrite, loadCheckpoint, readSnapshotSources,
  sameSourceRevisions, versionCutoff, versionFence, versionMetadata } from './presentationSnapshots.js';
import { compareVersions } from './versionComparison.js';

const stale = () => ApiError.conflict('The saved presentation, its sources, or its history changed. Refresh and try again.');
const busy = (row) => ['analyzing', 'generating'].includes(row.status);
const currentFence = (row) => ({ _id: row._id, owner: row.owner, project: row.project, updatedAt: row.updatedAt,
  planVersion: versionFence(revision(row)), qualitySourceEpoch: row.qualitySourceEpoch ?? null, status: row.status });
const versionRetained = (id) => ({ versionHistory: { $elemMatch: { id, createdAt: { $gt: versionCutoff() } } } });

async function requireDeck(userId, id) {
  return requireOwnedPresentation(userId, id, '+qualitySourceEpoch');
}

const publicEntry = ({ fingerprint: _fingerprint, ...entry }) => entry;

function sourceWarning(row, entry, sources) {
  if (!sources.ready || !isDeepStrictEqual((row.sourceFiles ?? []).map(String), entry.sourceFiles)) {
    return 'The historical source files are not all available in the current presentation.';
  }
  if (!sameSourceRevisions(entry.sourceRevisions, sources.revisions)) {
    return 'A source has changed since this checkpoint. Historical text is available; derived visuals and restore are unavailable.';
  }
  return null;
}

export async function listVersions(userId, id, { before }) {
  const row = await requireDeck(userId, id);
  const versions = (await checkpointIndex(row)).reverse();
  const start = before ? versions.findIndex((entry) => entry.id === before) + 1 : 0;
  if (before && !start) throw stale();
  const page = versions.slice(start, start + VERSION_LIMITS.pageSize);
  const sources = row.plan ? await readSnapshotSources(row) : null;
  const fingerprint = row.plan ? checkpointFingerprint(row, sources.revisions) : null;
  return { versions: page.map((entry) => ({ ...publicEntry(entry), matchesCurrent: entry.fingerprint === fingerprint })),
    next: start + page.length < versions.length ? page.at(-1).id : null, planVersion: revision(row) };
}

export async function createVersion(userId, id, { planVersion, name }) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const row = await requireDeck(userId, id);
    if (!row.plan || busy(row) || revision(row) !== planVersion) throw stale();
    const sources = await readSnapshotSources(row);
    if (!sources.ready) throw ApiError.conflict('The presentation sources must be available before saving a checkpoint.');
    const checkpoint = buildCheckpoint(row, sources.revisions, { reason: 'named', name, required: true });
    const history = await checkpointWrite(row, checkpoint);
    const filter = { ...currentFence(row), ...history.fence };
    if (history.existing) {
      if (await Presentation.exists(filter)) return { version: publicEntry(history.existing), deduplicated: true };
    } else {
      const update = await Presentation.updateOne(filter, history.update, { timestamps: false });
      if (update.matchedCount) return { version: versionMetadata(checkpoint), deduplicated: false };
    }
  }
  throw stale();
}

export async function getVersion(userId, id, versionId) {
  const row = await requireDeck(userId, id);
  const entry = await loadCheckpoint(row, versionId);
  const sources = await readSnapshotSources(row);
  const sourceIssue = sourceWarning(row, entry, sources);
  const visuals = sourceIssue ? [] : [...(await pinnedVisualDescriptors({ ...row, plan: entry.plan })).values()];
  const warning = sourceIssue ?? (visuals.length < pinnedPictures(entry.plan).length
    ? 'A historical picture rendition is unavailable. The exact version cannot be restored.' : null);
  if (!await Presentation.exists({ ...currentFence(row), ...versionRetained(versionId) })) throw stale();
  const matchesCurrent = Boolean(row.plan && checkpointFingerprint(row, sources.revisions) === entry.fingerprint);
  return { version: { ...versionMetadata(entry), plan: entry.plan, sourceRevisions: entry.sourceRevisions },
    planVersion: revision(row), matchesCurrent,
    sourceWarning: warning, canRestore: !warning && !busy(row) && !matchesCurrent,
    ...(visuals.length && { visuals }),
    comparison: compareVersions(entry, row.plan, resolveTheme(row.visualStyle).id, {
      files: (row.sourceFiles ?? []).map(String), revisions: sources.revisions,
    }) };
}

export async function getVersionAsset(userId, id, versionId, slideNumber) {
  const row = await requireDeck(userId, id);
  const version = await loadCheckpoint(row, versionId);
  const slide = version.plan.slides[slideNumber - 1];
  if (!slide) throw ApiError.notFound('Slide not found.');
  const kind = slide.type === 'appendix' && slide.tableRecommendation ? 'table' : slide.type;
  if (!['chart', 'table', 'image'].includes(kind)) return null;
  const savedAsset = kind === 'chart' ? slide.chartData : kind === 'table' ? slide.tableData : null;
  if (savedAsset) return savedAsset;
  const sourceState = await readSnapshotSources(row);
  if (sourceWarning(row, version, sourceState)) throw stale();
  const asset = await getSlideAssets({ ...row, plan: version.plan }, {
    kind, chartType: effectiveChartType(slide), sourceReferences: slide.sourceReferences,
  });
  const latest = await readSnapshotSources(row);
  if (sourceWarning(row, version, latest) || !await Presentation.exists({ ...currentFence(row), ...versionRetained(versionId) })) throw stale();
  if (kind === 'image' && asset && !matchesImageType(asset.contentType, Buffer.from(asset.data.slice(0, 24), 'base64'))) return null;
  return asset;
}

const needsGrid = ({ type, chartData, tableData, tableRecommendation, design }) =>
  !design && (type === 'chart' && !chartData || (type === 'table' || type === 'appendix' && tableRecommendation) && !tableData);

async function validateRestore(row, entry) {
  await validatePictureChanges(row, entry.plan, { all: true });
  const references = collectPlanReferences(entry.plan);
  const selected = new Set(entry.sourceFiles);
  if (references.some(({ fileId }) => !selected.has(fileId))) {
    throw ApiError.unprocessable('This snapshot contains a citation outside its source set.');
  }
  if (entry.plan.slides.some((slide) => [slide.chartData?.source, slide.tableData?.source].some((source) => source && !selected.has(source.fileId)))) {
    throw ApiError.unprocessable('A historical chart or table references an unavailable source.');
  }
  if (references.length) {
    const docs = await DocumentContent.find({ project: row.project, file: { $in: [...new Set(references.map(({ fileId }) => fileId))] } })
      .select('file fileName sourceReferences textBlocks sections tables sheets images.source images.name images.ocr.text').lean();
    const catalog = new Map(docs.flatMap(({ file, fileName, sourceReferences }) =>
      [...buildFileCatalog({ fileId: String(file), fileName, references: sourceReferences ?? [] })]));
    const remaining = new Map();
    for (const { fileId, refKey } of references) {
      if (catalog.has(catalogKey(fileId, refKey))) continue;
      if (!remaining.has(fileId)) remaining.set(fileId, new Set());
      remaining.get(fileId).add(refKey);
    }
    for (const [key, { entry: ref }] of excerptPlanningSources(docs, remaining)) catalog.set(key, ref);
    if (verifyCitations(references, catalog).dropped.length) throw ApiError.unprocessable('A historical citation no longer resolves.');
  }

  if (!renderPlanSchema.safeParse(entry.plan).success || !planSupportsUndo(entry.plan) || row.plan && !planSupportsUndo(row.plan)) {
    throw ApiError.unprocessable('This snapshot or the current deck cannot be restored and undone with the current editor.');
  }
  for (const plan of [row.plan, entry.plan].filter(Boolean)) {
    const roundTrip = await prepareEditedPlan({ ...row, plan }, editedPlanSchema.parse(plan));
    // Defaults missing from legacy plans may normalize on save. Compare their
    // normalized shape, while retaining the original stored snapshot on restore.
    if (!isDeepStrictEqual(editedPlanSchema.parse(roundTrip), editedPlanSchema.parse(plan))
      || !isDeepStrictEqual(roundTrip.slides.map(({ sourceReferences }) => sourceReferences), plan.slides.map(({ sourceReferences }) => sourceReferences))) {
      throw ApiError.unprocessable('This snapshot cannot round-trip through editor undo without changing content.');
    }
  }
  const hasDependencies = entry.plan.slides.some((slide) =>
    (!slide.design && slide.type === 'image') || needsGrid(slide) || slide.chartData?.source || slide.tableData?.source);
  if (!hasDependencies) return;
  const sourceDocuments = await loadSourceDocuments({ ...row, plan: entry.plan });
  const grids = gridCandidates(sourceDocuments);
  const matchesGrid = (source, numeric) => grids.some((grid) => grid.fileId === source.fileId && grid.kind === source.kind
    && grid.name === source.grid && (!numeric || numericProfile(grid).series.length > 0));
  for (const slide of entry.plan.slides) {
    const { type, chartData, tableData, design } = slide;
    const image = !design && type === 'image' ? imageCandidatesFor({ slide, sourceDocuments, limit: 1 })[0]?.image : null;
    if (!design && type === 'image' && (!image || !isEmbeddable(image.contentType)
      || !matchesImageType(image.contentType, Buffer.from(image.data.slice(0, 24), 'base64')))
      || !design && type === 'chart' && !chartData && !deriveChartData({ slide, sourceDocuments, fallbackChartType: effectiveChartType(slide) })
      || type !== 'chart' && needsGrid(slide) && !deriveTableData({ slide, sourceDocuments })
      || chartData?.source && !matchesGrid(chartData.source, true)
      || tableData?.source && !matchesGrid(tableData.source, false)) {
      throw ApiError.unprocessable('A historical slide requires an image or source grid that is no longer usable.');
    }
  }
}

export async function restoreVersion(userId, id, versionId, { planVersion }) {
  const row = await requireDeck(userId, id);
  if (busy(row) || revision(row) !== planVersion || planVersion >= Number.MAX_SAFE_INTEGER) throw stale();
  const entry = await loadCheckpoint(row, versionId);
  const sources = await readSnapshotSources(row);
  const warning = sourceWarning(row, entry, sources);
  if (warning) throw ApiError.conflict(warning);
  if (row.plan && checkpointFingerprint(row, sources.revisions) === entry.fingerprint) {
    throw ApiError.conflict('This checkpoint already matches the saved presentation.');
  }
  await validateRestore(row, entry);
  const finalSources = await readSnapshotSources(row);
  if (sourceWarning(row, entry, finalSources)) throw stale();
  const identity = { ...qualityIdentityFor(row, []), sourceRevisions: finalSources.revisions };
  const result = await saveReviewedQualityChange({ presentation: row, files: finalSources.files, identity, plan: entry.plan,
    fence: versionRetained(versionId),
    checkpoint: row.plan ? { reason: 'before-restore', originatingVersionId: versionId, required: true } : null,
    lifecycle: { $set: { title: entry.plan.title, visualStyle: entry.theme, slideCount: entry.plan.slides.length,
      sourceReferences: collectPlanReferences(entry.plan), analysis: null, aiMetadata: null,
      critiqueStatus: 'stale', refinementStatus: 'stale' },
    $unset: { exportJob: 1, work: 1, critiqueWork: 1, refinementWork: 1 } },
  });
  if (!result) throw stale();
  return { ...result, restoredVersionId: versionId };
}
