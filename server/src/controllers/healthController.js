import env from '../config/env.js';
import { checkDatabase, getDatabaseStatus } from '../config/db.js';
import { LIMITS, SUPPORTED_EXTENSIONS, PLANNING_LIMITS } from '../config/constants.js';
import { getAiStatus } from '../services/ai/aiProvider.js';
import { checkStorage } from '../services/storageService.js';
import { designWritesEnabled } from '../services/presentation/designIntelligence/contract.js';

/** Liveness/readiness probe — intentionally unauthenticated. */
export function getHealth(req, res) {
  const database = getDatabaseStatus();
  res.status(200).json({
    success: true,
    data: {
      status: database.ready ? 'ok' : 'degraded',
      service: env.app.name,
      version: env.app.version,
      environment: env.app.env,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database,
      // Upload limits so the client can validate before sending a byte.
      // Values are configuration, never secrets.
      upload: {
        maxFileSizeBytes: env.upload.maxFileSizeBytes,
        maxFilesPerUpload: env.upload.maxFilesPerUpload,
        maxFilesPerProject: LIMITS.maxFilesPerProject,
        supportedExtensions: SUPPORTED_EXTENSIONS,
      },
      // Whether AI planning can run — provider id and model only, never keys.
      ai: {
        ...getAiStatus(),
        maxFilesPerPlan: PLANNING_LIMITS.maxFilesPerPlan,
        maxSlides: PLANNING_LIMITS.maxSlides,
        ...(designWritesEnabled() && { designRecommendations: true }),
      },
    },
  });
}

export function live(req, res) {
  res.json({ success: true, data: { status: 'ok' } });
}

export async function ready(req, res) {
  const checks = await Promise.allSettled([checkDatabase(), checkStorage()]);
  const dependencies = {
    database: checks[0].status === 'fulfilled' ? 'ok' : 'unavailable',
    storage: checks[1].status === 'fulfilled' ? 'ok' : 'unavailable',
    ai: getAiStatus().configured ? 'configured' : 'unconfigured',
  };
  const ok = dependencies.database === 'ok' && dependencies.storage === 'ok';
  res.status(ok ? 200 : 503).json({ success: ok, data: { status: ok ? 'ready' : 'unavailable', dependencies } });
}
