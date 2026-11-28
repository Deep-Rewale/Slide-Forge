import mongoose from 'mongoose';

/**
 * The normalized document model — the single shape every parser produces.
 *
 * Kept separate from UploadedFile because a large PDF/spreadsheet can
 * extract far more data than should live in the record that list views
 * query. MongoDB's 16 MB document limit applies, so the parser pipeline
 * enforces EXTRACTION_LIMITS before writing.
 *
 * All arrays default to empty: parsers only fill what the format has.
 */
const documentContentSchema = new mongoose.Schema(
  {
    processingRevision: Number,
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UploadedFile',
      required: true,
      unique: true,
      index: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
      maxlength: 255,
    },
    fileType: {
      type: String,
      required: true,
      maxlength: 12,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    textBlocks: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    sections: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    tables: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    images: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    /** Spreadsheet-only: one entry per sheet with rows/columns. */
    sheets: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    sourceReferences: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    stats: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true },
);

export default mongoose.model('DocumentContent', documentContentSchema);
