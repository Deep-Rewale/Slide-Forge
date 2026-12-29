import mongoose from 'mongoose';
import env from '../src/config/env.js';
import Project from '../src/models/Project.js';
import UploadedFile from '../src/models/UploadedFile.js';
import DocumentContent from '../src/models/DocumentContent.js';
import Presentation from '../src/models/Presentation.js';
import Slide from '../src/models/Slide.js';
import VisualAssetCatalog from '../src/models/VisualAssetCatalog.js';
import User from '../src/models/User.js';
import { assertStorageKey, cleanStaging, listStoredObjects, remove } from '../src/services/storageService.js';
import { versionCutoff } from '../src/services/presentation/presentationSnapshots.js';

const apply = process.argv.includes('--apply');
const before = new Date(Date.now() - 24 * 60 * 60_000);

async function reconcileDeletedProjects() {
  const candidates = { projects: 0, uploadedFiles: 0, documentContents: 0, presentations: 0, slides: 0, visualCatalogs: 0 };
  for (const id of await VisualAssetCatalog.distinct('project', { updatedAt: { $lt: before } })) {
    const project = await Project.findOne({ _id: id, updatedAt: { $lt: before } }).select('user').lean();
    if (!project || await User.exists({ _id: project.user })) continue;
    candidates.projects++;
    if (apply) await Project.deleteOne({ _id: project._id, user: project.user, updatedAt: { $lt: before } });
  }
  // Start with slides so a partial cleanup cannot strand them behind a removed presentation.
  for await (const slide of Slide.find({ updatedAt: { $lt: before } }).select('presentation').lean().cursor()) {
    const parent = await Presentation.findById(slide.presentation).select('project updatedAt').lean();
    if (parent && (parent.updatedAt >= before || await Project.exists({ _id: parent.project }))) continue;
    candidates.slides += 1;
    if (apply) await Slide.deleteOne({ _id: slide._id, presentation: slide.presentation });
  }
  for (const [name, model] of Object.entries({ uploadedFiles: UploadedFile, documentContents: DocumentContent, presentations: Presentation })) {
    for await (const row of model.find({ updatedAt: { $lt: before } }).select('project').lean().cursor()) {
      if (await Project.exists({ _id: row.project })) continue;
      candidates[name] += 1;
      if (apply) await model.deleteOne({ _id: row._id, project: row.project, updatedAt: { $lt: before } });
    }
  }
  for await (const row of VisualAssetCatalog.find({ updatedAt: { $lt: before } }).select('file project').lean().cursor()) {
    if (await Project.exists({ _id: row.project }) && await UploadedFile.exists({ _id: row.file, project: row.project })) continue;
    candidates.visualCatalogs++;
    if (apply) await VisualAssetCatalog.deleteOne({ _id: row._id, updatedAt: { $lt: before } });
  }
  return candidates;
}

try {
  await mongoose.connect(env.db.uri, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5_000 });
  const records = await reconcileDeletedProjects();
  const cutoff = versionCutoff();
  const expiredVersions = { 'versionHistory.createdAt': { $lte: cutoff } };
  const histories = await Presentation.countDocuments(expiredVersions);
  if (apply) await Presentation.updateMany(expiredVersions,
    { $pull: { versionHistory: { createdAt: { $lte: cutoff } } } }, { timestamps: false });
  let objects = 0;
  for await (const { key, modifiedAt } of listStoredObjects()) {
    if (!(modifiedAt < before)) continue;
    try {
      assertStorageKey(key);
    } catch {
      continue;
    }
    if (key.startsWith('visuals/')) {
      const fileId = key.slice('visuals/'.length, 'visuals/'.length + 24);
      if (await VisualAssetCatalog.exists({ file: fileId,
        $or: ['original', 'export', 'preview', 'thumbnail'].map((kind) => ({ [`assets.renditions.${kind}.key`]: key })) })) continue;
      objects++;
      if (apply) await remove(key, { strict: true });
      continue;
    }
    const model = key.startsWith('uploads/') ? UploadedFile : Presentation;
    const field = key.startsWith('uploads/') ? 'storagePath' : 'generatedFilePath';
    const references = await model.find({ [field]: key }).select('project updatedAt').lean();
    let present = false;
    for (const row of references) {
      if (row.updatedAt >= before || await Project.exists({ _id: row.project })) {
        present = true;
        break;
      }
    }
    if (present) continue;
    objects += 1;
    if (apply) await remove(key, { strict: true });
  }
  const staged = await cleanStaging({ apply, before });
  console.log(`${apply ? 'Removed' : 'Eligible'}: ${JSON.stringify(records)}; ${objects} stored objects; ${staged} abandoned staged files; ${histories} histories with expired checkpoints.`);
} catch (error) {
  console.error(`Storage reconciliation failed (${error.name}); rerun the dry run and check service permissions.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
