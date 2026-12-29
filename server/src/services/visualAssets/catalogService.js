import VisualAssetCatalog from '../../models/VisualAssetCatalog.js';
import UploadedFile from '../../models/UploadedFile.js';
import Project from '../../models/Project.js';
import ApiError from '../../utils/ApiError.js';
import storage from '../storageService.js';
import { pictureKey, pinnedPictures } from '../presentation/design/ownedPictures.js';
import { digest, IMAGE_POLICY } from './policy.js';

const catalogId = (file, revision) => `${file}:${revision}`;
const renditions = ['original', 'export', 'preview', 'thumbnail'];

export async function publishVisualCatalog(file, { pictures = [], pictureIssues = [] }) {
  if (!pictures.length && !pictureIssues.length) return;
  const fileId = String(file._id);
  const uploads = new Map();
  const assets = pictures.map((picture) => ({
    id: digest(`${fileId}:${JSON.stringify(picture.locator)}`).slice(0, 32),
    locator: picture.locator,
    classification: picture.locator.kind === 'upload' ? 'unknown' : 'document-figure',
    caption: picture.caption || undefined,
    alt: picture.alt || undefined,
    renditions: Object.fromEntries(renditions.map((name) => {
      const { bytes, contentType, width, height } = picture[name];
      const checksum = digest(bytes);
      const originalUpload = name === 'original' && picture.locator.kind === 'upload';
      const key = originalUpload ? file.storagePath : `visuals/${fileId}-${checksum}.${contentType.split('/')[1]}`;
      if (!originalUpload) uploads.set(key, bytes);
      return [name, { key, checksum, contentType, width, height, size: bytes.length }];
    })),
  }));
  const entries = [...uploads];
  for (let index = 0; index < entries.length; index += 4) {
    const results = await Promise.allSettled(entries.slice(index, index + 4)
      .map(([key, bytes]) => storage.writeVisual(key.slice('visuals/'.length), bytes)));
    const failed = results.find(({ status }) => status === 'rejected');
    if (failed) throw failed.reason;
  }
  const revision = file.processingRevision;
  await VisualAssetCatalog.updateOne({ _id: catalogId(fileId, revision) }, { $setOnInsert: {
    schemaVersion: 1, project: file.project, file: fileId, revision, fileName: file.originalName, assets, issues: pictureIssues,
  } }, { upsert: true });
}

// Source files are the explicit consent boundary for a presentation. Do not
// resolve by asset id alone, even when the project has a matching file.
async function readCatalogs(presentation, refs, list) {
  const fileIds = new Set((presentation.sourceFiles ?? []).map(String));
  const allowed = new Set(list ? fileIds : refs.map(({ fileId }) => fileId).filter((id) => fileIds.has(id)));
  if (!allowed.size || !await Project.exists({ _id: presentation.project, user: presentation.owner })) return { rows: [], files: [] };
  const files = await UploadedFile.find({ project: presentation.project, _id: { $in: [...allowed] },
    processingStatus: 'processed', processingRevision: { $exists: true } }).select('processingRevision originalName').lean();
  const latest = new Map(files.map(({ _id, processingRevision }) => [String(_id), processingRevision]));
  const ids = new Set(list ? files.map(({ _id, processingRevision }) => catalogId(_id, processingRevision)) : []);
  for (const { fileId, revision } of refs) if (latest.get(fileId) >= revision) ids.add(catalogId(fileId, revision));
  const rows = await VisualAssetCatalog.find({ _id: { $in: [...ids] }, project: presentation.project, schemaVersion: 1 }).lean();
  return { rows, files };
}

function descriptor(asset, row) {
  const { width, height, contentType, checksum } = asset.renditions.export;
  return { ref: { fileId: String(row.file), id: asset.id, revision: row.revision },
    fileName: row.fileName, locator: asset.locator, width, height, aspectRatio: width / height, contentType, checksum,
    classification: asset.classification, caption: asset.caption, alt: asset.alt,
    processingStatus: 'ready', available: true };
}

async function lookup(presentation, refs, list = false) {
  const { rows, files } = await readCatalogs(presentation, refs, list);
  const wanted = new Set(refs.map(pictureKey));
  const latest = new Map(files.map(({ _id, processingRevision }) => [String(_id), processingRevision]));
  return {
    records: rows.flatMap((row) => row.assets.map((asset) => ({ ...descriptor(asset, row), renditions: asset.renditions }))
      .filter(({ ref }) => wanted.has(pictureKey(ref)) || list && latest.get(ref.fileId) === ref.revision)),
    issues: rows.flatMap((row) => row.issues.map((message) => ({ fileName: row.fileName, message }))),
  };
}

const publicRecord = ({ renditions: _renditions, ...record }) => record;

export async function listVisualAssets(presentation) {
  const { records, issues } = await lookup(presentation, pinnedPictures(presentation.plan), true);
  return { assets: records.map(publicRecord).sort((a, b) => pictureKey(a.ref).localeCompare(pictureKey(b.ref))), issues };
}

export async function listRecommendationAssets(presentation) {
  const pinned = pinnedPictures(presentation.plan);
  const cited = new Set(presentation.plan.slides.flatMap(({ sourceReferences }) => sourceReferences.map(({ fileId }) => fileId)));
  const exact = new Set(pinned.map(pictureKey));
  const { records } = await lookup(presentation, pinned, true);
  const latest = new Map();
  for (const { ref } of records) latest.set(ref.fileId, Math.max(latest.get(ref.fileId) ?? 0, ref.revision));
  const current = records.filter(({ ref }) => !exact.has(pictureKey(ref)) && cited.has(ref.fileId)
    && ref.revision === latest.get(ref.fileId))
    .sort((a, b) => pictureKey(a.ref).localeCompare(pictureKey(b.ref))).slice(0, 24);
  const selected = [...records.filter(({ ref }) => exact.has(pictureKey(ref))).sort((a, b) =>
    pictureKey(a.ref).localeCompare(pictureKey(b.ref))), ...current];
  const verified = [];
  for (let i = 0; i < selected.length; i += 6) {
    const batch = await Promise.all(selected.slice(i, i + 6).map(async (item) => {
      const { key, size } = item.renditions.export;
      return await storage.hasSize(key, size) ? publicRecord(item) : null;
    }));
    verified.push(...batch.filter(Boolean));
  }
  return verified;
}

async function readVerified(rendition) {
  try {
    const bytes = await storage.read(rendition.key, rendition.size);
    if (bytes.length === rendition.size && digest(bytes) === rendition.checksum) return bytes;
  } catch {
    // Never return a key, path or provider error through an image endpoint.
  }
  return null;
}

export async function getVisualAsset(presentation, ref, size) {
  const { records: [asset] } = await lookup(presentation, [ref]);
  const rendition = asset?.renditions[size];
  if (!rendition || !['preview', 'thumbnail'].includes(size)) throw ApiError.notFound('Image revision unavailable.');
  const bytes = await readVerified(rendition);
  if (!bytes) throw ApiError.notFound('Image rendition unavailable.');
  // Do not serve a private rendition following a concurrent source/project deletion.
  const { rows } = await readCatalogs(presentation, [ref], false);
  if (!rows.length) throw ApiError.notFound('Image revision unavailable.');
  return { bytes, contentType: rendition.contentType };
}

export async function validatePictureChanges(presentation, plan, { all = false } = {}) {
  const previous = new Set(pinnedPictures(presentation.plan).map(pictureKey));
  const refs = pinnedPictures(plan).filter((ref) => all || !previous.has(pictureKey(ref)));
  if (!refs.length) return;
  const { records } = await lookup(presentation, refs);
  if (records.length !== refs.length || records.some(({ width, height }) => width < 32 || height < 32)) {
    throw ApiError.unprocessable('A pinned image revision is unavailable, too small, or is not from this presentation’s source files.');
  }
  for (const record of records) if (!await storage.hasSize(record.renditions.export.key, record.renditions.export.size)) {
    throw ApiError.unprocessable('A pinned image rendition is unavailable. Replace or remove it before continuing.');
  }
}

export async function pinnedVisualDescriptors(presentation) {
  const { records } = await lookup(presentation, pinnedPictures(presentation.plan));
  const assets = new Map();
  for (const record of records) {
    const { key, size } = record.renditions.export;
    if (await storage.hasSize(key, size)) assets.set(pictureKey(record.ref), publicRecord(record));
  }
  return assets;
}

export async function loadVisualExport(presentation) {
  const refs = pinnedPictures(presentation.plan);
  if (!refs.length) return [];
  const { records } = await lookup(presentation, refs);
  if (records.length !== refs.length) throw ApiError.unprocessable('A pinned image revision is unavailable. Replace or remove it before exporting.');
  const byChecksum = new Map();
  let total = 0;
  const visuals = [];
  for (const record of records) {
    const rendition = record.renditions.export;
    const mediaKey = `${record.ref.fileId}-${rendition.checksum}`;
    let data = byChecksum.get(mediaKey);
    if (!data) {
      total += rendition.size;
      if (total > IMAGE_POLICY.deckBytes) throw ApiError.unprocessable('The pinned images exceed the deck’s 24 MiB image budget.');
      const bytes = await readVerified(rendition);
      if (!bytes) throw ApiError.unprocessable('A pinned image rendition is missing or changed. Replace or remove it before exporting.');
      data = `${rendition.contentType};base64,${bytes.toString('base64')}`;
      byChecksum.set(mediaKey, data);
    }
    visuals.push({ asset: publicRecord(record), mediaKey, data });
  }
  return visuals;
}

export async function deleteVisualCatalog(file) {
  const rows = await VisualAssetCatalog.find({ file: file._id, project: file.project }).lean();
  await VisualAssetCatalog.deleteMany({ file: file._id, project: file.project });
  const keys = new Set(rows.flatMap(({ assets }) => assets.flatMap(({ renditions: item }) =>
    Object.values(item).map(({ key }) => key).filter((key) => key.startsWith('visuals/')))));
  for (const key of keys) await storage.remove(key);
}
