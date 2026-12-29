import mongoose from 'mongoose';

const rendition = new mongoose.Schema({
  key: { type: String, required: true },
  checksum: { type: String, required: true },
  contentType: { type: String, required: true },
  width: { type: Number, required: true },
  height: { type: Number, required: true },
  size: { type: Number, required: true },
}, { _id: false });

const item = new mongoose.Schema({
  id: { type: String, required: true },
  locator: { type: mongoose.Schema.Types.Mixed, required: true },
  classification: { type: String, enum: ['unknown', 'document-figure'], required: true },
  caption: String,
  alt: String,
  renditions: {
    original: rendition, preview: rendition, thumbnail: rendition, export: rendition,
  },
}, { _id: false });

const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  schemaVersion: { type: Number, required: true },
  project: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  file: { type: mongoose.Schema.Types.ObjectId, required: true },
  revision: { type: Number, required: true },
  fileName: { type: String, required: true },
  assets: [item],
  issues: [String],
}, { timestamps: true });
schema.index({ file: 1, revision: 1 });

export default mongoose.model('VisualAssetCatalog', schema);
