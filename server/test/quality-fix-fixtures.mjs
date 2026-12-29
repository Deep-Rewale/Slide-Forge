import { constrainBox } from '../src/services/presentation/planEditing.js';
import { resolveTheme } from '../src/services/presentation/pptx/pptxTheme.js';
import { measureSlide } from '../src/services/presentation/quality/qualityLayout.js';

export const theme = resolveTheme('professional');
export const fileId = '500000000000000000000002';
const citation = { fileId, refKey: 'csv::table=1::row=2', fileName: 'results.csv', label: 'Row 2', format: 'csv' };

export function makeFixPlan() {
  const slides = ['title', 'text', 'text', 'chart', 'table', 'conclusion'].map((type, index) => ({
    slideNumber: index + 1, type, title: `Quarterly review ${index + 1}`, subtitle: 'Performance comparison',
    keyPoints: [], bodyContent: `Regional revenue reached ${120 + index}.`, speakerNotes: 'Keep this delivery note.',
    sourceReferences: [citation],
  }));
  slides[3].chartRecommendation = { chartType: 'column', description: 'Compare the reported regions.' };
  slides[3].chartData = { title: 'Regional revenue', categories: ['North', 'South'], series: [{ name: 'Revenue', values: [120, 95] }] };
  slides[4].tableData = { header: ['Region', 'Revenue'], rows: [['North', '120'], ['South', '95']] };
  // Exercise distinct template/consistency groups so either fix can also apply alone.
  slides[2].subtitle = '';
  const plan = { title: 'Quarterly review', estimatedSlideCount: slides.length, slides };
  for (const slide of slides.slice(1, 3)) {
    const layout = measureSlide(slide, plan, theme);
    const title = layout.find(({ kind }) => kind === 'title').rect;
    const peer = layout.find(({ kind }) => kind === (slide.subtitle ? 'subtitle' : 'bodyContent')).rect;
    slide.textPlacement = { title: { ...constrainBox({ ...title, y: peer.y - .012 }), align: 'right' } };
  }
  return plan;
}
