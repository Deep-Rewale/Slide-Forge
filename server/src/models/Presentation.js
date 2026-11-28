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
presentationSchema.index({ generatedFilePath: 1 });

export default mongoose.model('Presentation', presentationSchema);
