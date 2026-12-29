import { ADVANCED_POLICY } from '../designRegistry.js';
import { resolveDesignSlide } from '../resolveSlide.js';
import { advancedLayouts } from './catalog.js';
import { inspectPinnedComposition } from './resolve.js';

const continuationTypes = new Set(['text', 'executive-summary', 'agenda', 'timeline', 'process', 'conclusion', 'appendix', 'table']);
const overflow = new Set(['TEXT_OVERFLOW', 'LEDGER_OVERFLOW']);
const maxContinuationPages = 8;

export function reviewSequence(plan, visualAssets) {
  const slides = plan.slides.map((slide) => {
    if (slide.design?.policy !== ADVANCED_POLICY || slide.design.material?.consistency
      || slide.design.material?.page || slide.type === 'appendix') return null;
    return resolveDesignSlide(slide, plan, { visualAssets });
  });
  const runs = [];
  for (let start = 0; start < slides.length;) {
    const scene = slides[start];
    let end = start + 1;
    while (scene && slides[end]?.rhythm === scene.rhythm) end++;
    if (end - start >= 3) {
      const alternatives = [];
      for (let index = start + 1; index < end; index += 2) {
        const candidate = slides[index].comparison.candidates.find(({ eligible, rhythm }) => eligible
          && rhythm !== scene.rhythm && rhythm !== slides[index - 1]?.rhythm && rhythm !== slides[index + 1]?.rhythm);
        if (candidate) alternatives.push({ index, candidate });
      }
      runs.push({ start, end: end - 1, rhythm: scene.rhythm, alternatives });
    }
    start = end;
  }
  return runs;
}

/** Preview only. The caller must explicitly save the returned plan against its reviewed revision. */
export function proposeContinuation(plan, index, { maxSlides = 60, createId = () => globalThis.crypto.randomUUID() } = {}) {
  const slide = plan.slides[index];
  const unavailable = (reason) => ({ reason, pages: [], plan: null });
  if (slide?.design?.policy !== ADVANCED_POLICY) return unavailable('Select a Stage E slide.');
  const { design } = slide;
  const existing = resolveDesignSlide(slide, plan);
  if (!existing.diagnostics.some(({ code }) => overflow.has(code))) return unavailable('No remaining text or ledger overflow.');
  if (design.material?.page || !continuationTypes.has(slide.type) || design.asset || design.pictures || design.metric || design.continuity
    || design.material?.second || design.material?.metrics || slide.chartData
    || design.visualization && !['table', 'matrix'].includes(design.visualization.kind)) {
    return unavailable('This slide contains material that must be kept together. Review the fit diagnostics for alternatives.');
  }
  const isTable = Boolean(slide.tableData);
  const body = slide.bodyContent ?? '';
  const ends = Array.from(body.matchAll(/(?:\r?\n)[ \t]*(?:\r?\n)(?:[ \t]*\r?\n)*/g),
    (match) => match.index + match[0].length);
  const paragraphs = [0, ...ends].map((start, n) => ({ field: 'paragraph', value: body.slice(start, ends[n] ?? body.length) }))
    .filter(({ value }) => value.length);
  const units = isTable ? slide.tableData.rows.map((value) => ({ field: 'row', value })) : [
    ...paragraphs,
    ...(design.material?.blocks ?? []).map((value) => ({ field: 'block', value })),
    ...(slide.keyPoints ?? []).map((value) => ({ field: 'point', value })),
  ];
  if (units.length < 2) return unavailable('No safe paragraph, supporting-item, or row boundary is available.');
  const layout = advancedLayouts(design.theme, slide.type).find(({ advanced }) => advanced.family === (isTable ? 'ledger' : 'reading'));
  if (!layout) return unavailable('No compatible continuation composition exists for this slide type.');
  const layoutPin = { id: layout.id, version: layout.version };
  const root = design.slideId;
  const maxPages = Math.min(maxContinuationPages, maxSlides - plan.slides.length + 1);
  if (maxPages < 2) return unavailable('The deck is already at its slide limit.');
  function makePage(batch, n, total, slideId) {
    const items = (name) => batch.filter(({ field }) => field === name).map(({ value }) => value);
    const blocks = items('block');
    const { blocks: _old, ...material } = design.material ?? {};
    const { textPlacement: placement, ...base } = slide;
    return {
      ...base,
      ...(n === 0 && placement && { textPlacement: placement }),
      slideNumber: index + n + 1,
      bodyContent: isTable && n === 0 ? slide.bodyContent : items('paragraph').join(''),
      keyPoints: isTable && n === 0 ? slide.keyPoints : items('point'),
      speakerNotes: n === 0 ? slide.speakerNotes : '',
      ...(isTable && { tableData: { ...slide.tableData, rows: items('row') } }),
      design: { ...design, slideId, layout: layoutPin, material: {
        ...material,
        ...(isTable && n === 0 && _old?.length && { blocks: _old }),
        ...(blocks.length > 0 && { blocks }),
        page: { root, index: n + 1, total },
      } },
    };
  }
  const safe = (page) => !inspectPinnedComposition(page, plan).reasons.some(({ code }) => code !== 'INCOMPATIBLE_OVERRIDE');
  const batches = [];
  for (let start = 0; start < units.length;) {
    const n = batches.length;
    if (n >= maxPages) return unavailable('A complete continuation would exceed the allowed page or deck limit.');
    let end = start + 1;
    while (end <= units.length && safe(makePage(units.slice(start, end), n, maxPages, root))) end++;
    if (end === start + 1) return unavailable('An intact item, header, or row still cannot fit at the approved type floor.');
    batches.push(units.slice(start, end - 1));
    start = end - 1;
  }
  if (batches.length < 2) return unavailable('The material fits in a single compatible composition.');
  const pages = batches.map((batch, n) => makePage(batch, n, batches.length, n ? createId() : root));
  if (!pages.every(safe)) return unavailable('The numbered pages need more room than this composition provides.');
  const slides = [...plan.slides.slice(0, index), ...pages, ...plan.slides.slice(index + 1)].map((entry, n) =>
    entry.slideNumber === n + 1 ? entry : { ...entry, slideNumber: n + 1 });
  const next = { ...plan, slides, estimatedSlideCount: slides.length };
  // Leave room for version metadata in the 512 KiB checkpoint envelope.
  if (new TextEncoder().encode(JSON.stringify(next)).length > 500 * 1024) {
    return unavailable('A complete continuation would exceed the checkpoint budget.');
  }
  return { reason: null, pages, plan: next };
}
