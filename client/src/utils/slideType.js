/** Human labels for the controlled plan slide-type enum (mirrors the server). */
export const SLIDE_TYPE_LABELS = {
  title: 'Title',
  agenda: 'Agenda',
  section: 'Section',
  'executive-summary': 'Executive summary',
  text: 'Text',
  comparison: 'Comparison',
  metric: 'Metric',
  chart: 'Chart',
  table: 'Table',
  timeline: 'Timeline',
  process: 'Process',
  quote: 'Quote',
  image: 'Image',
  conclusion: 'Conclusion',
  appendix: 'Appendix',
};

export function slideTypeLabel(type) {
  return SLIDE_TYPE_LABELS[type] || type;
}

export default SLIDE_TYPE_LABELS;
