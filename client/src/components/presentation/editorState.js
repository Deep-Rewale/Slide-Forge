export const LAYOUTS = {
  title: 'Title slide',
  text: 'Title + content',
  agenda: 'Agenda',
  section: 'Section divider',
  'executive-summary': 'Executive summary',
  comparison: 'Two column / comparison',
  metric: 'Metric cards',
  chart: 'Chart + insights',
  table: 'Table',
  timeline: 'Timeline',
  process: 'Process',
  quote: 'Quote',
  image: 'Image + text',
  conclusion: 'Conclusion',
  appendix: 'Appendix',
};

const HISTORY_LIMIT = 60;
export const AUTOSAVE_DELAY = 1100;

export function historyReducer(state, action) {
  const { past, present, future } = state;
  if (action.type === 'undo' && past.length) {
    return { past: past.slice(0, -1), present: past.at(-1), future: [present, ...future], group: null };
  }
  if (action.type === 'redo' && future.length) {
    return { past: [...past, present], present: future[0], future: future.slice(1), group: null };
  }
  if (action.type === 'endGroup') return state.group ? { ...state, group: null } : state;
  if (action.type !== 'edit') return state;
  const next = action.update(present);
  if (next === present) return state;
  const grouped = action.group && state.group === action.group;
  return {
    past: grouped ? past : [...past.slice(1 - HISTORY_LIMIT), present],
    present: next,
    future: [],
    group: action.group ?? null,
  };
}

export function replaceSlide(plan, index, update) {
  const previous = plan.slides[index];
  if (!previous) return plan;
  const slide = update(previous);
  if (slide === previous) return plan;
  const slides = [...plan.slides];
  slides[index] = slide;
  return { ...plan, slides };
}

export function withSlides(plan, slides) {
  return {
    ...plan, estimatedSlideCount: slides.length,
    slides: slides.map((slide, index) =>
      slide.slideNumber === index + 1 ? slide : { ...slide, slideNumber: index + 1 }),
  };
}

export function newSlide(type) {
  return {
    type: type === 'blank' ? 'text' : type,
    slideNumber: 1,
    title: 'Untitled slide',
    subtitle: '',
    bodyContent: '',
    keyPoints: [],
    sourceReferences: [],
    speakerNotes: '',
    visualRecommendation: '',
    chartRecommendation: null,
    tableRecommendation: null,
  };
}
