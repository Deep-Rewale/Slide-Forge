import mongoose from 'mongoose';
import { FILE_PROCESSING_STATUSES } from '../config/constants.js';

/**
 * An uploaded source file.
 *
 * Holds identity, storage and processing state only. The normalized
 * document produced by the parser lives in `DocumentContent` (referenced
 * via `documentId`) so a large extraction never inflates this record.
 */
const uploadedFileSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    originalName: {
      type: String,
      required: true,
      maxlength: 255,
    },
    storedName: {
      type: String,
      required: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      maxlength: 120,
    },
    /** Canonical parser kind: pdf | docx | xlsx | csv | pptx | txt | png | jpeg | webp */
    extension: {
      type: String,
      required: true,
      maxlength: 12,
    },
    size: {
      type: Number,
      required: true,
      min: 0,
    },
    /** Relative to the storage root — never sent to clients. */
    storagePath: {
      type: String,
      required: true,
      maxlength: 512,
    },
    /** SHA-256 of the stored bytes; supports dedupe/verification later. */
    checksum: {
      type: String,
      maxlength: 64,
      default: null,
    },
    processingStatus: {
      type: String,
      enum: FILE_PROCESSING_STATUSES,
      default: 'uploaded',
    },
    processingError: {
      type: String,
      default: null,
      maxlength: 1000,
    },
    work: {
      type: new mongoose.Schema({ availableAt: Date, token: String, attempts: Number }, { _id: false }),
      default: undefined,
    },
    processingRevision: { type: Number, default: 0 },
    /** Which parser produced the extraction (parser registry id). */
    parserType: {
      type: String,
      default: null,
      maxlength: 40,
    },
    /** Reference into DocumentContent once extraction succeeds. */
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentContent',
      default: null,
      index: true,
    },
    /** Small, non-sensitive facts for list views (page count, sheet names…). */
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true },
);

uploadedFileSchema.index({ project: 1, createdAt: -1 });
uploadedFileSchema.index({ processingStatus: 1, 'work.availableAt': 1 });
uploadedFileSchema.index({ storagePath: 1 });

export default mongoose.model('UploadedFile', uploadedFileSchema);
