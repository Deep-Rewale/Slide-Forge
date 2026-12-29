import Presentation from '../../../models/Presentation.js';
import UploadedFile from '../../../models/UploadedFile.js';
import { editedPlanSchema } from '../../../validators/planEditingSchemas.js';
import { toPublicPresentation } from '../../presentationService.js';
import { exportVersion } from '../workspaceService.js';
import { buildCheckpoint, checkpointWrite } from '../presentationSnapshots.js';
import { buildQualityState, planVersionFilter, queuedQualityFields, startQualityAnalysis } from './qualityService.js';

export const readQualityFiles = (presentation) => UploadedFile.find({ project: presentation.project, _id: { $in: presentation.sourceFiles ?? [] } })
  .select('_id originalName extension processingStatus').lean();

/** Count all issue subjects, including those omitted from the stored report. */
export function createsQualityFinding(before, after) {
  const subject = ({ issueType, slideNumber, evidence }) =>
    JSON.stringify([issueType, slideNumber, evidence.element, evidence.elements]);
  const counts = new Map();
  for (const issue of before) {
    const key = subject(issue);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const issue of after) {
    const key = subject(issue);
    const count = counts.get(key) ?? 0;
    if (!count) return true;
    counts.set(key, count - 1);
  }
  return false;
}

export function planSupportsUndo(plan) {
  const parsed = editedPlanSchema.safeParse(plan);
  if (!parsed.success) return false;
  return plan.slides.every(({ textPlacement, chartData, keyPoints }, index) =>
    // The ordinary save path needs chart provenance and filters blank bullets.
    (!chartData || chartData.source) && !keyPoints?.some((point) => !point.trim())
    && Object.entries(textPlacement ?? {}).every(([role, rect]) => {
      const normalized = parsed.data.slides[index].textPlacement?.[role];
      return normalized && ['x', 'y', 'w', 'h', 'align'].every((field) => rect[field] === normalized[field]);
    }));
}

/** A reviewed edit and replacement deterministic lease commit together. */
export async function saveReviewedQualityChange({ presentation, files, identity, plan, fence, lifecycle = {}, checkpoint }) {
  const sourcesReady = identity.sourceRevisions.every(({ fileId, documentId }) =>
    documentId && files.some((file) => String(file._id) === fileId && file.processingStatus === 'processed'));
  const previous = checkpoint && sourcesReady ? buildCheckpoint(presentation, identity.sourceRevisions, checkpoint) : null;
  const history = await checkpointWrite(presentation, previous);
  const nextIdentity = { ...identity, presentationVersion: identity.presentationVersion + 1 };
  const updated = await Presentation.findOneAndUpdate({
    _id: presentation._id, project: presentation.project, owner: presentation.owner,
    planVersion: planVersionFilter(identity.presentationVersion),
    updatedAt: presentation.updatedAt, status: presentation.status,
    qualitySourceEpoch: presentation.qualitySourceEpoch ?? null,
    $and: [fence, history.fence],
  }, {
    $inc: { planVersion: 1 },
    $set: {
      plan, status: 'planned', generationStatus: 'none', generationError: null, processingError: null,
      generatedPlanVersion: exportVersion(presentation),
      ...queuedQualityFields(nextIdentity),
      ...lifecycle.$set,
    },
    ...(lifecycle.$unset && { $unset: lifecycle.$unset }),
    ...history.update,
  }, { returnDocument: 'after' }).select('+qualityReport').lean();
  if (!updated) return null;
  startQualityAnalysis();
  return {
    presentation: toPublicPresentation(updated, { files, includeAnalysis: false }),
    quality: buildQualityState(updated, nextIdentity, { includeReport: false }),
  };
}
