import mongoose from 'mongoose';
import { SLIDE_TYPES } from '../config/constants.js';

/**
 * One slide inside a presentation. Content, charts and source references are
 * stored as structured data so slides can be re-rendered, edited and
 * regenerated independently.
 */
const slideSchema = new mongoose.Schema(
  {
    presentation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Presentation',
      required: true,
      index: true,
    },
    order: {
      type: Number,
      required: true,
      min: 0,
    },
    type: {
      type: String,
      enum: SLIDE_TYPES,
      required: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    subtitle: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    content: {
      type: mongoose.Schema.Types.Mixed,
      default: [],
    },
    layout: {
      type: String,
      default: null,
    },
    charts: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    images: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    sourceReferences: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    speakerNotes: {
      type: String,
      default: '',
      maxlength: 5000,
    },
  },
  { timestamps: true },
);

slideSchema.index({ presentation: 1, order: 1 });

export default mongoose.model('Slide', slideSchema);
