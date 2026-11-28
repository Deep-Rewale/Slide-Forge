/**
 * Deterministic Phase 4 fixtures — plans, source documents and themes used
 * by the smoke suite and the manual PPTX verification script.
 *
 * Every plan here satisfies `presentationPlanSchema` exactly (the renderer
 * validates with the full zod schema), so a fixture failure always means the
 * renderer changed shape, not that the fixture drifted. No randomness: the
 * same inputs must always produce byte-identical plans.
 */

export const FILE_IDS = Object.freeze({
  doc: 'a'.repeat(24),
  sheet: 'b'.repeat(24),
  csv: 'c'.repeat(24),
  image: 'd'.repeat(24),
});

/** Enriched source reference exactly as the citation resolver stores it. */
export function ref(fileId, fileName, refKey, label, extra = {}) {
  return { fileId, fileName, refKey, label, ...extra };
}

/** Minimal slide record: every schema field present with its default. */
function slide(overrides) {
  return {
    slideNumber: 1,
    type: 'text',
    title: 'Slide title',
    subtitle: '',
    keyPoints: [],
    bodyContent: '',
    visualRecommendation: '',
    chartRecommendation: null,
    tableRecommendation: null,
    sourceReferences: [],
    speakerNotes: '',
    ...overrides,
  };
}

/** Base plan shell; `slides` supplied per fixture. */
export function basePlan(slides, overrides = {}) {
  return {
    title: 'Quarterly Business Review',
    subtitle: 'Q3 results and outlook',
    objective: 'Summarize Q3 performance for the leadership team',
    audience: 'Leadership team',
    estimatedSlideCount: slides.length,
    themeHints: [],
    slides,
    ...overrides,
  };
}

const NOTES = 'Keep this to two minutes; the appendix holds the detail.';

/**
 * One slide for every PLAN_SLIDE_TYPE (all 15), in enum order, with speaker
 * notes and realistic content so every layout primitive is exercised.
 */
export function allTypesPlan() {
  const types = [
    'title',
    'agenda',
    'section',
    'executive-summary',
    'text',
    'comparison',
    'metric',
    'chart',
    'table',
    'timeline',
    'process',
    'quote',
    'image',
    'conclusion',
    'appendix',
  ];

  const perType = {
    title: () => ({
      subtitle: 'Prepared for the leadership team',
      keyPoints: [],
      bodyContent: '',
    }),
    agenda: () => ({
      keyPoints: ['Results overview', 'Regional deep dive', 'Risks and outlook', 'Decisions needed'],
    }),
    section: () => ({ subtitle: 'Part one of three', keyPoints: [] }),
    'executive-summary': () => ({
      keyPoints: [
        'Revenue grew 12% quarter over quarter',
        'Churn improved to 3.1%',
        'Two regions opened ahead of plan',
      ],
      bodyContent: 'All figures are drawn from the attached workbook and CSV extract.',
    }),
    text: () => ({
      keyPoints: ['Pipeline coverage holds at 3.2x', 'Hiring plan is on track'],
      bodyContent: 'Details are tracked in the operating review.',
    }),
    comparison: () => ({
      keyPoints: ['North: 14% growth', 'North: 3.0% churn', 'South: 2% growth', 'South: 4.4% churn'],
    }),
    metric: () => ({
      keyPoints: ['12% revenue growth', '3.1% churn rate', '3.2x pipeline coverage', '94% CSAT'],
    }),
    chart: () => ({
      keyPoints: ['North leads growth', 'South is nearly flat'],
      chartRecommendation: { chartType: 'bar', description: 'Compare revenue by region' },
      sourceReferences: [
        ref(FILE_IDS.sheet, 'regional.xlsx', 'xlsx:Revenue!B2', 'Sheet "Revenue" · B2', {
          format: 'xlsx',
          sheet: 'Revenue',
          cell: 'B2',
        }),
      ],
    }),
    table: () => ({
      keyPoints: ['Exact figures by quarter'],
      tableRecommendation: { description: 'Quarterly detail by region', columns: ['Region', 'Q1', 'Q2', 'Q3'] },
      sourceReferences: [
        ref(FILE_IDS.csv, 'regional.csv', 'csv:r1', 'Row 1', { format: 'csv', row: 1 }),
      ],
    }),
    timeline: () => ({
      keyPoints: ['Kickoff in July', 'Beta in August', 'General availability in September', 'Review in October'],
    }),
    process: () => ({
      keyPoints: ['Collect inputs', 'Draft the plan', 'Review with finance', 'Publish the deck'],
    }),
    quote: () => ({
      keyPoints: ['"The regional model is working — South needs attention next quarter." — COO'],
      bodyContent: 'Raised during the operating review.',
    }),
    image: () => ({
      keyPoints: ['The dashboard below is the single source of truth for weekly reviews.'],
      bodyContent: 'Screenshots are captured from the analytics workspace.',
      sourceReferences: [
        ref(FILE_IDS.image, 'dashboard.png', 'image:whole', 'Whole image', { format: 'image' }),
      ],
    }),
    conclusion: () => ({
      keyPoints: ['Growth is broad-based', 'Focus on the south next quarter', 'Approve the hiring plan'],
    }),
    appendix: () => ({
      keyPoints: ['Regional methodology', 'Metric definitions'],
      bodyContent: 'Full detail lives in the source workbook.',
    }),
  };

  const slides = types.map((type, index) =>
    slide({
      slideNumber: index + 1,
      type,
      title: `${type.charAt(0).toUpperCase()}${type.slice(1).replace('-', ' ')} view`,
      speakerNotes: NOTES,
      ...perType[type](),
    }),
  );
  return basePlan(slides);
}

/** Numeric spreadsheet + table source: a chart/table can always derive data. */
export function numericSourceDocuments() {
  const header = ['region', 'q1', 'q2', 'q3'];
  const body = [
    ['north', '100', '120', '140'],
    ['south', '90', '90', '92'],
    ['east', '60', '70', '85'],
    ['west', '45', '52', '61'],
  ];
  return [
    {
      file: FILE_IDS.sheet,
      fileName: 'regional.xlsx',
      fileType: 'xlsx',
      sheets: [{ name: 'Revenue', rows: [header, ...body] }],
      tables: [],
      images: [],
      imageBytes: [],
    },
    {
      file: FILE_IDS.csv,
      fileName: 'regional.csv',
      fileType: 'csv',
      sheets: [],
      tables: [{ name: 'regional', header, rows: body, rowCount: 5, columnCount: 4 }],
      images: [],
      imageBytes: [],
    },
  ];
}

/** Sources with no grids and no images (chart → MISSING_CHART_DATA, etc.). */
export function textOnlySourceDocuments() {
  return [
    {
      file: FILE_IDS.doc,
      fileName: 'notes.docx',
      fileType: 'docx',
      sheets: [],
      tables: [],
      images: [],
      imageBytes: [],
    },
  ];
}

/** Single chart slide plan for one chart type (plan vocabulary). */
export function chartPlan(chartType) {
  return basePlan([
    slide({
      slideNumber: 1,
      type: 'chart',
      title: 'Revenue by region',
      keyPoints: ['North leads growth', 'South is flat'],
      chartRecommendation: { chartType, description: `Compare revenue by region (${chartType})` },
      speakerNotes: NOTES,
      sourceReferences: [
        ref(FILE_IDS.sheet, 'regional.xlsx', 'xlsx:Revenue!B2', 'Sheet "Revenue" · B2', {
          format: 'xlsx',
          sheet: 'Revenue',
          cell: 'B2',
        }),
      ],
    }),
  ]);
}

/** Single table slide plan. */
export function tablePlan() {
  return basePlan([
    slide({
      slideNumber: 1,
      type: 'table',
      title: 'Quarterly detail',
      keyPoints: ['Exact figures by quarter'],
      tableRecommendation: { description: 'Quarterly detail', columns: ['Region', 'Q1', 'Q2', 'Q3'] },
      speakerNotes: NOTES,
      sourceReferences: [
        ref(FILE_IDS.csv, 'regional.csv', 'csv:r1', 'Row 1', { format: 'csv', row: 1 }),
      ],
    }),
  ]);
}

/** A table bigger than one slide can hold (rows and columns both overflow). */
export function bigTableSourceDocuments({ rows = 30, columns = 12 } = {}) {
  const header = Array.from({ length: columns }, (_, index) =>
    index === 0 ? 'label' : `metric_${index}`,
  );
  const body = Array.from({ length: rows }, (_, rowIndex) =>
    Array.from({ length: columns }, (_, columnIndex) =>
      columnIndex === 0 ? `Row ${rowIndex + 1}` : String((rowIndex + 1) * (columnIndex + 1) * 10),
    ),
  );
  return [
    {
      file: FILE_IDS.csv,
      fileName: 'big-table.csv',
      fileType: 'csv',
      sheets: [],
      tables: [{ name: 'big', header, rows: body, rowCount: rows + 1, columnCount: columns }],
      images: [],
      imageBytes: [],
    },
  ];
}

/** Image source document; `pngBase64` is the real extracted asset bytes. */
export function imageSourceDocuments(pngBase64) {
  return [
    {
      file: FILE_IDS.image,
      fileName: 'dashboard.png',
      fileType: 'png',
      sheets: [],
      tables: [],
      images: [{ contentType: 'image/png', width: 4, height: 4 }],
      imageBytes: [{ contentType: 'image/png', data: pngBase64 }],
    },
  ];
}

/** Single image slide plan. */
export function imagePlan() {
  return basePlan([
    slide({
      slideNumber: 1,
      type: 'image',
      title: 'Weekly review dashboard',
      keyPoints: ['The dashboard is the single source of truth.'],
      bodyContent: 'Captured from the analytics workspace.',
      speakerNotes: NOTES,
      sourceReferences: [
        ref(FILE_IDS.image, 'dashboard.png', 'image:whole', 'Whole image', { format: 'image' }),
      ],
    }),
  ]);
}

/** Content long enough to force wrapping, shrinking and truncation. */
export function longContentPlan() {
  const longPoint = (index) =>
    `Point ${index}: ${'Regional performance stayed resilient across every metric we track, including pipeline coverage, conversion and retention. '.repeat(3)}`;
  return basePlan([
    slide({
      slideNumber: 1,
      type: 'text',
      title: 'Everything that happened this quarter, in exhaustive detail',
      subtitle: 'A long-form walkthrough for the record',
      keyPoints: Array.from({ length: 12 }, (_, index) => longPoint(index + 1)),
      bodyContent:
        'Closing narrative: '.repeat(1) +
        'This paragraph repeats at length so the fitting engine must shrink and clamp it: '.repeat(20),
      speakerNotes: NOTES,
    }),
  ]);
}

/** Full theme object with fonts outside the cross-platform-safe set. */
export function unsafeFontTheme(overrides = {}) {
  return {
    id: 'custom',
    name: 'Custom Unsafe',
    background: 'FFFFFF',
    primary: '222222',
    secondary: '555555',
    accent: 'AA5500',
    text: '111111',
    mutedText: '666666',
    fontHeading: 'Papyrus', // not in the safe set → FONT_FALLBACK
    fontBody: 'Comic Sans MS', // not in the safe set → FONT_FALLBACK
    cornerRadius: 0.05,
    spacing: 0.3,
    ...overrides,
  };
}

/** Plan that must be rejected by schema validation (missing slide title). */
export function invalidPlan() {
  const plan = allTypesPlan();
  plan.slides[0].title = '';
  return plan;
}

export default {
  FILE_IDS,
  ref,
  basePlan,
  allTypesPlan,
  numericSourceDocuments,
  textOnlySourceDocuments,
  chartPlan,
  tablePlan,
  bigTableSourceDocuments,
  imageSourceDocuments,
  imagePlan,
  longContentPlan,
  unsafeFontTheme,
  invalidPlan,
};
