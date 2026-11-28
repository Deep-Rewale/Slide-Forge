import { z } from 'zod';

/**
 * Document-analysis schema — the structured intermediate representation the
 * planning prompt consumes (spec IR: facts, metrics, comparisons, trends,
 * entities, conclusions, uncertainties, plus purpose/topics/sections and the
 * table/chart/quotation/cross-file observations).
 *
 * Every claim carries:
 *   - `importance`      high | medium | low (drives what reaches the plan)
 *   - `sourceReferences` citations the model must copy verbatim from the
 *                        catalog we supplied — `{ fileId, refKey }` only.
 *                        The service verifies each citation against the real
 *                        document afterwards; unknown ones are discarded and
 *                        recorded as uncertainties (a model can hallucinate).
 *
 * Versioned: bump when the shape changes so stored analyses and prompts can
 * be told apart.
 */
export const DOCUMENT_ANALYSIS_SCHEMA_VERSION = '1.0.0';

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const citation = z.object({
  fileId: z.string().regex(objectIdPattern, 'Unknown file id'),
  refKey: z.string().min(1).max(200),
});

const importance = z.enum(['high', 'medium', 'low']);
const citations = z.array(citation).max(40).default([]);

const fact = z.object({
  statement: z.string().min(1).max(1000),
  importance,
  sourceReferences: citations,
});

export const documentAnalysisSchema = z.object({
  purpose: z.string().min(1).max(1000),
  topics: z.array(z.string().min(1).max(200)).max(30).default([]),
  sections: z
    .array(
      z.object({
        title: z.string().min(1).max(300),
        summary: z.string().min(1).max(2000),
        sourceReferences: citations,
      }),
    )
    .max(50)
    .default([]),
  facts: z.array(fact).max(80).default([]),
  metrics: z
    .array(
      z.object({
        label: z.string().min(1).max(300),
        value: z.string().min(1).max(200),
        unit: z.string().max(100).default(''),
        context: z.string().max(500).default(''),
        importance,
        sourceReferences: citations,
      }),
    )
    .max(60)
    .default([]),
  comparisons: z
    .array(
      z.object({
        subject: z.string().min(1).max(300),
        description: z.string().min(1).max(1000),
        importance,
        sourceReferences: citations,
      }),
    )
    .max(30)
    .default([]),
  trends: z
    .array(
      z.object({
        description: z.string().min(1).max(1000),
        direction: z.enum(['up', 'down', 'flat', 'unknown']),
        importance,
        sourceReferences: citations,
      }),
    )
    .max(30)
    .default([]),
  entities: z
    .array(
      z.object({
        name: z.string().min(1).max(300),
        role: z.string().max(300).default(''),
        sourceReferences: citations,
      }),
    )
    .max(40)
    .default([]),
  conclusions: z
    .array(
      z.object({
        statement: z.string().min(1).max(1000),
        importance,
        sourceReferences: citations,
      }),
    )
    .max(30)
    .default([]),
  uncertainties: z
    .array(
      z.object({
        note: z.string().min(1).max(1000),
        sourceReferences: citations,
      }),
    )
    .max(30)
    .default([]),
  tables: z
    .array(
      z.object({
        name: z.string().min(1).max(300),
        description: z.string().min(1).max(1000),
        potentialUse: z.string().max(500).default(''),
        sourceReferences: citations,
      }),
    )
    .max(20)
    .default([]),
  charts: z
    .array(
      z.object({
        title: z.string().min(1).max(300),
        chartType: z.enum(['bar', 'line', 'pie', 'area', 'scatter']),
        rationale: z.string().min(1).max(1000),
        sourceReferences: citations,
      }),
    )
    .max(20)
    .default([]),
  quotes: z
    .array(
      z.object({
        text: z.string().min(1).max(1000),
        sourceReferences: citations,
      }),
    )
    .max(20)
    .default([]),
  crossFileRelationships: z
    .array(
      z.object({
        description: z.string().min(1).max(1000),
        fileIds: z.array(z.string().regex(objectIdPattern)).min(2).max(10),
        sourceReferences: citations,
      }),
    )
    .max(20)
    .default([]),
});

export default documentAnalysisSchema;
