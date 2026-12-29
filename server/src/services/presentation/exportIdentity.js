import { createHash, randomUUID } from 'node:crypto';
import env from '../../config/env.js';
import { RENDERER_VERSION } from '../../config/constants.js';
import { resolveTheme } from './pptx/pptxTheme.js';
import { checkpointFingerprint, checkpointIndex, sameSourceRevisions, snapshotHash } from './presentationSnapshots.js';
import { usesVersionedDesign } from './design/designPins.js';

const rendererConfiguration = snapshotHash([RENDERER_VERSION, env.generation]);
const designConfiguration = (plan) => usesVersionedDesign(plan)
  ? snapshotHash(plan.slides.map(({ design }) => design ?? null)) : undefined;
export const artifactChecksum = (bytes) => createHash('sha256').update(bytes).digest('hex');

export async function createExportIdentity(row, sources) {
  const fingerprint = checkpointFingerprint(row, sources.revisions);
  const versions = await checkpointIndex(row);
  const design = designConfiguration(row.plan);
  return {
    jobId: randomUUID(), presentationId: String(row._id), planVersion: row.planVersion ?? 0,
    snapshotHash: fingerprint, versionId: versions.find((entry) => entry.fingerprint === fingerprint)?.id ?? null,
    sourceRevisions: sources.revisions, sourceStates: sources.states, sourceEpoch: row.qualitySourceEpoch ?? null,
    theme: resolveTheme(row.visualStyle).id, rendererVersion: RENDERER_VERSION, rendererConfiguration,
    ...(design && { designConfiguration: design }),
  };
}

export function matchesExportIdentity(identity, row, sources) {
  return Boolean(identity && !sources.busy
    && identity.presentationId === String(row._id) && identity.planVersion === (row.planVersion ?? 0)
    && identity.sourceEpoch === (row.qualitySourceEpoch ?? null)
    && identity.theme === resolveTheme(row.visualStyle).id && identity.rendererConfiguration === rendererConfiguration
    && identity.designConfiguration === designConfiguration(row.plan)
    && sameSourceRevisions(identity.sourceRevisions, sources.revisions)
    && sameSourceRevisions(identity.sourceStates, sources.states));
}

export function publicExportArtifact(artifact) {
  if (!artifact) return null;
  const { sourceEpoch: _epoch, sourceStates: _states, rendererConfiguration: _config, visualSourceFiles: _visuals, ...publicFields } = artifact;
  return publicFields;
}
