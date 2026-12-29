import { GENERATION_LIMITS } from '../../../config/constants.js';
import { TYPE } from '../pptx/pptxLayoutEngine.js';

export const QUALITY_ANALYSIS_VERSION = '1.1.0';
export const QUALITY_THRESHOLDS = Object.freeze({
  bullets: GENERATION_LIMITS.maxBulletsPerSlide,
  bulletWords: 24,
  slideWords: GENERATION_LIMITS.maxBulletsPerSlide * 24,
  narrativeSlides: 5,
  sectionShare: 1 / 3,
  consecutiveSlides: 4,
  overlap: 0.2,
  boundsTolerance: 0.001,
  bodyFont: 10,
  titleFont: 18,
  tableFont: 9,
  chartCategories: 12,
  comparableFontDelta: TYPE.body - TYPE.small,
  marginDelta: 0.025,
  spacingDelta: 0.04,
  bodyAreaShare: 0.5,
  maxFindings: 500,
});

export const QUALITY_CATEGORIES = Object.freeze(['content', 'structure', 'readability', 'layout', 'consistency', 'data', 'completeness']);
export const QUALITY_SEVERITIES = Object.freeze(['info', 'warning', 'critical']);

// category, severity, label, evidence interpretation, suggested next step
export const QUALITY_RULES = Object.freeze({
  'empty-slide': ['content', 'critical', 'Empty slide', 'There is no visible content on this slide.', 'Add content or remove the slide.'],
  'missing-title': ['content', 'warning', 'Missing slide title', 'The selected layout expects a title.', 'Add a short title that states the slide’s purpose.'],
  'excessive-bullets': ['content', 'warning', 'Too many bullet points', 'The bullet count exceeds the standard render budget.', 'Prioritize the essential points or split the slide.'],
  'long-bullet': ['readability', 'warning', 'Very long bullet', 'At least one bullet exceeds the reading-length threshold.', 'Shorten the indicated bullets or move detail to notes.'],
  'excessive-text': ['readability', 'warning', 'Dense slide text', 'The visible prose exceeds the word budget for a standard slide.', 'Keep the main takeaway on the slide and move detail to notes.'],
  'repeated-bullets': ['content', 'info', 'Repeated bullet points', 'One or more bullets repeat the same normalized wording on this slide.', 'Keep the clearest version of each point.'],
  'duplicate-slide': ['structure', 'warning', 'Duplicate slide content', 'The slide repeats the same normalized title and substantive content.', 'Check whether both copies serve a purpose.'],
  'missing-opening': ['structure', 'warning', 'No opening title slide', 'The first slide is not a title slide.', 'Add or move an opening title slide to the beginning.'],
  'missing-conclusion': ['structure', 'warning', 'No conclusion slide', 'A multi-topic deck has no conclusion before its appendices.', 'Summarize the takeaway before supporting material.'],
  'excessive-sections': ['structure', 'info', 'Many section dividers', 'Section dividers form a large share of this deck.', 'Check that each divider introduces enough content.'],
  'repeated-layout': ['structure', 'info', 'Long run of the same layout', 'Several consecutive slides use the same content layout.', 'Vary the layout if it helps explain the material.'],
  'element-outside-bounds': ['layout', 'warning', 'Element outside slide bounds', 'The element rectangle is entirely outside the slide.', 'Check the placement and move it back to the slide.'],
  'element-exceeds-bounds': ['layout', 'warning', 'Element extends beyond slide bounds', 'Part of the element rectangle is outside the slide.', 'Resize or reposition the element within the slide.'],
  'invalid-element-bounds': ['layout', 'warning', 'Invalid element geometry', 'The element has invalid coordinates or dimensions.', 'Reset the element to its layout position.'],
  'element-overlap': ['layout', 'warning', 'Content boxes overlap', 'Two visible content boxes share substantial space.', 'Check the overlap in the preview and separate the content if needed.'],
  'small-text': ['readability', 'warning', 'Very small text', 'The estimated fitted type is below the threshold for its role.', 'Shorten the copy or give it more room.'],
  'excessive-empty-space': ['layout', 'info', 'Crowded copy leaves assigned space unused', 'A manual text box uses much less than its template area while carrying substantial copy.', 'Use more of the assigned region if the compact box is not intentional.'],
  'inconsistent-title-size': ['consistency', 'info', 'Inconsistent title sizing', 'Comparable slides use noticeably different fitted title sizes.', 'Review the title length or placement to restore a consistent scale.'],
  'inconsistent-body-size': ['consistency', 'info', 'Inconsistent body sizing', 'Comparable slides use noticeably different fitted body sizes.', 'Review body length and available space.'],
  'inconsistent-footer': ['consistency', 'info', 'Inconsistent source footer', 'The footer differs from the shared footer anchor.', 'Review the source footer placement.'],
  'inconsistent-margins': ['consistency', 'info', 'Inconsistent title margin', 'A comparable slide starts its title at a different horizontal position.', 'Check whether the different margin is intentional.'],
  'inconsistent-spacing': ['consistency', 'info', 'Inconsistent title/subtitle spacing', 'Comparable slides place their subtitles at noticeably different distances from the title.', 'Review the spacing and title placement.'],
  'empty-table': ['data', 'warning', 'No table data', 'There are no usable body cells to display.', 'Provide a source grid or enter table rows.'],
  'missing-table-headers': ['data', 'warning', 'Missing table headers', 'At least one column has no usable label.', 'Give each column a short, descriptive label.'],
  'excessive-table-rows': ['data', 'warning', 'Table rows exceed layout capacity', 'Some source rows will be summarized or omitted from this slide.', 'Show the important rows and retain the full detail in the source.'],
  'excessive-table-columns': ['data', 'warning', 'Table columns exceed layout capacity', 'The table has more columns than this layout displays.', 'Keep the most relevant columns on the slide.'],
  'small-table-text': ['readability', 'warning', 'Very small table text', 'The renderer uses a compact font for this many visible columns.', 'Show fewer columns or split the table across slides.'],
  'missing-chart-data': ['data', 'warning', 'No chart data', 'No usable data was provided or derived for this chart.', 'Choose a numeric source grid or use a non-chart layout.'],
  'empty-chart-series': ['data', 'warning', 'Empty chart series', 'At least one series has no numerical values.', 'Supply values or remove the empty series.'],
  'invalid-chart-data': ['data', 'warning', 'Invalid or insufficient chart data', 'Chart values do not satisfy the shape or numeric requirements of the chart type.', 'Check the points, category lengths and chart type.'],
  'excessive-chart-categories': ['data', 'warning', 'Too many chart categories', 'The selected data exceeds the chart category budget.', 'Group categories or focus on the ones that matter most.'],
  'missing-chart-labels': ['data', 'warning', 'Missing chart labels', 'One or more required category or series labels are blank.', 'Label the data so readers can interpret the chart.'],
  'missing-image': ['completeness', 'warning', 'No image metadata', 'No eligible extracted image was found in the presentation’s normalized sources.', 'Select an image source or use a different layout.'],
});
