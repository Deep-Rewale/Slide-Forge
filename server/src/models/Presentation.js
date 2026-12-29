import mongoose from 'mongoose';
import {
  PRESENTATION_STATUSES,
  PRESENTATION_TYPES,
  VISUAL_STYLES,
  GENERATION_STATUSES,
} from '../config/constants.js';

/**
 * A generated presentation: the plan the AI produced, the resulting slides,
 * the source references backing it and the path of the built PPTX file.
 *
 * Phase 3 owns everything up to `plan`: source files, the brief, the AI
 * analysis, the validated PresentationPlan and provider metadata. Phase 4
 * fills the `generation*` fields and `generatedFilePath` when it renders
 * the PPTX — a file is only recorded after ZIP/XML validation and storage succeed.
 *
 * `plan` is only ever written after it passed Zod validation — a failed run
 * records `processingError` and leaves `plan` null, so clients can never
 * observe a malformed plan.
 */
const presentationSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Presentation title is required'],
      trim: true,
      maxlength: 200,
    },
    presentationType: {
      type: String,
      enum: PRESENTATION_TYPES,
      default: 'general',
    },
    visualStyle: {
      type: String,
      enum: VISUAL_STYLES,
      default: 'professional',
    },
    slideCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: PRESENTATION_STATUSES,
      default: 'draft',
    },
    /** Source files (processed only) that were fed to the AI. */
    sourceFiles: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'UploadedFile',
      },
    ],
    /** The planning brief supplied by the user. */
    objective: {
      type: String,
      default: '',
      maxlength: 500,
    },
    audience: {
      type: String,
      default: '',
      maxlength: 300,
    },
    requestedSlideCount: {
      type: Number,
      default: null,
      min: 0,
    },
    /** Intermediate AI analysis (structured facts), kept for traceability. */
    analysis: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    /**
     * The validated PresentationPlan. Written only after schema validation
     * and source-reference verification succeed.
     */
    plan: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    planVersion: { type: Number, default: 0, min: 0 },
    // Bounded private snapshots. Co-located so preserving the previous plan
    // and restoring another can commit atomically on standalone MongoDB.
    versionHistory: { type: [mongoose.Schema.Types.Mixed], default: undefined, select: false },
    exportJob: { type: mongoose.Schema.Types.Mixed, select: false },
    exportArtifact: { type: mongoose.Schema.Types.Mixed, select: false },
    // Optional Stage B report. The quality service validates it and checks freshness on read.
    qualityReport: { type: mongoose.Schema.Types.Mixed, select: false },
    // Bumped before a referenced extraction is replaced/deleted so a fix CAS
    // cannot race an ordinary source mutation on standalone MongoDB.
    qualitySourceEpoch: { type: Number, select: false },
    /**
     * Phase 7 quality-analysis job state (Stage C). Separate from `status`/
     * `work` so planning, rendering and quality never claim each other.
     * `qualityStatus`: none | queued | processing | complete | failed.
     * `qualityJob` keeps the requested identity for deduplication; `qualityWork`
     * is the durable-work lease. Only these fields plus `qualityReport` are
     * ever written by quality analysis.
     */
    qualityStatus: {
      type: String,
      enum: ['none', 'queued', 'processing', 'complete', 'failed'],
      default: 'none',
    },
    /** User-safe quality failure message; never a stack or path. */
    qualityError: { type: String, default: null },
    /** `{ identity, queuedAt }` — the revision identity this job was queued for. */
    qualityJob: { type: mongoose.Schema.Types.Mixed, default: null },
    qualityWork: {
      type: new mongoose.Schema({ availableAt: Date, token: String, attempts: Number }, { _id: false }),
      default: undefined,
    },
    critiqueStatus: { type: String, enum: ['queued', 'processing', 'complete', 'failed', 'stale'], select: false },
    critiqueJob: { type: mongoose.Schema.Types.Mixed, select: false },
    critiqueError: { type: String, select: false },
    critiqueReport: { type: mongoose.Schema.Types.Mixed, select: false },
    critiqueWork: {
      type: new mongoose.Schema({ availableAt: Date, token: String, attempts: Number }, { _id: false }),
      select: false,
    },
    refinementStatus: { type: String, enum: ['queued', 'processing', 'ready', 'failed', 'stale', 'expired', 'applied', 'rejected'], select: false },
    refinementJob: { type: mongoose.Schema.Types.Mixed, select: false },
    refinementError: { type: String, select: false },
    refinementProposal: { type: mongoose.Schema.Types.Mixed, select: false },
    designRequest: { type: mongoose.Schema.Types.Mixed, select: false },
    designResult: { type: mongoose.Schema.Types.Mixed },
    designStatus: { type: String, enum: ['queued', 'processing', 'ready', 'failed', 'stale', 'expired', 'applied', 'rejected'], select: false },
    designJob: { type: mongoose.Schema.Types.Mixed, select: false },
    designProposal: { type: mongoose.Schema.Types.Mixed, select: false },
    designError: { type: String, select: false },
    designWork: { type: mongoose.Schema.Types.Mixed, select: false },
    refinementWork: {
      type: new mongoose.Schema({ availableAt: Date, token: String, attempts: Number }, { _id: false }),
      select: false,
    },
    generatedPlanVersion: { type: Number, default: null, min: 0 },
    slides: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Slide',
      },
    ],
    sourceReferences: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    /**
     * AI provenance: provider, model, prompt/schema versions.
     * Never contains API keys or raw prompt text.
     */
    work: {
      type: new mongoose.Schema({ availableAt: Date, token: String, attempts: Number }, { _id: false }),
      default: undefined,
    },
    aiMetadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    /** User-safe failure message for `status: failed`; never a stack/path. */
    processingError: {
      type: String,
      default: null,
    },
    /**
     * Storage-relative key of the generated PPTX (e.g. `generated/<id>.pptx`).
     * Never an absolute path, never sent to clients — downloads stream it
     * through the authenticated endpoint.
     */
    generatedFilePath: {
      type: String,
      default: null,
    },
    /** PPTX generation sub-status — see GENERATION_STATUSES. */
    generationStatus: {
      type: String,
      enum: GENERATION_STATUSES,
      default: 'none',
    },
    /**
     * Structured renderer warnings (`{ code, slideNumber, message }`).
     * Warnings explain what was reduced or dropped; they never fail a run.
     */
    generationWarnings: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    /** User-safe generation failure message; never a stack or path. */
    generationError: {
      type: String,
      default: null,
    },
    /** Theme id used for the last successful render (`professional`…). */
    generatedTheme: {
      type: String,
      default: null,
    },
    /** Renderer version that produced the current file (RENDERER_VERSION). */
    rendererVersion: {
      type: String,
      default: null,
    },
    generatedAt: {
      type: Date,
      default: null,
    },
    generatedFileSize: {
      type: Number,
      default: null,
      min: 0,
    },
    /**
     * Bounded render metadata (chart/table/image inventory) retained for
     * traceability. Contains no filesystem paths and no source payload.
     */
    generationMeta: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true },
);

presentationSchema.index({ status: 1, 'work.availableAt': 1 });
presentationSchema.index({ qualityStatus: 1, 'qualityWork.availableAt': 1 });
presentationSchema.index({ critiqueStatus: 1, 'critiqueWork.availableAt': 1 });
presentationSchema.index({ refinementStatus: 1, 'refinementWork.availableAt': 1 });
presentationSchema.index({ designStatus: 1, 'designWork.availableAt': 1 });
presentationSchema.index({ generatedFilePath: 1 });

export default mongoose.model('Presentation', presentationSchema);
