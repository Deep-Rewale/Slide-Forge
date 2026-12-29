import { randomUUID } from 'node:crypto';
import { ADVANCED_POLICY, PREMIUM_POLICY } from '../src/services/presentation/design/designRegistry.js';
import { advancedLayouts } from '../src/services/presentation/design/advanced/catalog.js';
import { proposeContinuation } from '../src/services/presentation/design/advanced/review.js';
import { premiumRegistry } from '../src/services/presentation/design/premium/packages.js';
import { normalizeBox } from '../src/services/presentation/planEditing.js';
import { refinementPlan } from './stage-d-refinement-fixture.mjs';

export const block = (role, label, text) => ({ id: randomUUID(), role, label, text });
const metric = (label, value, unit = 'count') => ({ id: randomUUID(), label, value, unit, basis: 'actual', period: 'P4' });
const art = (id) => ({ id, version: 1, focal: { x: .63, y: .51 } });

export function stageEPlan(slides, title) {
  return { title, estimatedSlideCount: slides.length, slides: slides.map((slide, n) => ({ ...slide, slideNumber: n + 1 })) };
}

export function pinE(slide, ...preferences) {
  const layouts = advancedLayouts(slide.design.theme, slide.type);
  const pin = [...preferences, 'reading'].map((name) => layouts.find(({ advanced }) => advanced.family === name)).find(Boolean);
  return {
    ...slide,
    design: { ...slide.design, policy: ADVANCED_POLICY, layout: { id: pin.id, version: pin.version } },
  };
}

export function stageESequence(theme, options = {}, genre = false) {
  const source = refinementPlan(theme, options, genre);
  const slides = source.slides.map((slide) => pinE(slide, ...({
    title: slide.design.asset ? ['reveal', 'portrait', 'figure'] : ['statement'],
    section: slide.design.asset ? ['portrait', 'figure'] : ['statement'],
    agenda: ['sequence', 'columns', 'rail'],
    'executive-summary': ['rail', 'article', 'register'],
    text: ['article', 'columns'],
    comparison: ['pair'],
    metric: ['measure'],
    chart: [slide.tableData ? 'evidence' : 'plot', 'plot', 'ledger'],
    table: ['matrix', 'ledger'],
    timeline: ['sequence', 'alternating', 'rail'],
    process: ['alternating', 'sequence', 'columns', 'rail'],
    quote: ['quote'],
    image: ['figure', 'portrait'],
    conclusion: slide.design.asset ? ['figure', 'portrait'] : ['register', 'rail', 'statement'],
    appendix: ['ledger'],
  }[slide.type])));
  const comparison = slides[5];
  comparison.design.material = { blocks: comparison.keyPoints.map((copy, n) => block('option', n ? 'Latest period' : 'Opening period', copy)) };
  comparison.keyPoints = [];
  if (['studio-pop', 'venture'].includes(theme)) {
    const article = slides[4];
    article.design.material = { blocks: [
      block('context', 'Context', article.bodyContent),
      block('action', 'First item', article.keyPoints[0]),
      block('action', 'Second item', article.keyPoints[1]),
    ] };
    article.bodyContent = '';
    article.keyPoints = [];
  }
  if (genre) {
    // Keep the approved signature plates in the genre sequences. The controlled
    // decks exercise Stage E pins on all fifteen types for comparison.
    for (const index of theme === 'cinematic' ? [2, 13] : [0, 2, 13]) slides[index] = source.slides[index];
    const article = slides[4];
    const image = slides[12];
    const chart = slides[7];
    if (['venture', 'dispatch', 'research-folio'].includes(theme)) {
      const context = {
        venture: ['Capacity is shared across a small pilot.', 'The count does not measure the effect of staffing.'],
        dispatch: ['The quay had a closed loading edge.', 'The account describes one location.'],
        'research-folio': ['The study compares repeated transect visits.', 'The illustration encodes no measured results.'],
      }[theme];
      const copy = article.bodyContent || article.design.material.blocks[0].text;
      const actions = article.keyPoints.length ? article.keyPoints : article.design.material.blocks.slice(1).map(({ text }) => text);
      slides[4] = pinE({ ...article, subtitle: actions.join(' '), bodyContent: '', keyPoints: [], design: {
        ...article.design, material: { blocks: [
          block('context', 'Context', context[0]), block('approach', 'What was done', copy), block('limitation', 'Limit', context[1]),
        ] },
      } }, 'case', 'article');
    }
    if (['studio-pop', 'research-folio'].includes(theme)) {
      slides[12] = pinE({ ...image, subtitle: 'Two crops of the same original plate', design: {
        ...image.design, material: { caption: 'First crop', second: { ...image.design.asset, focal: { x: .22, y: .54 }, caption: 'Second crop' },
          ...(theme === 'research-folio' && { consistency: 'scientific-figure' }) },
      } }, 'diptych');
    }
    if (theme === 'data-intelligence') {
      const { values } = chart.chartData.series[0];
      slides[7] = pinE({ ...chart, design: { ...chart.design, material: { consistency: 'finance', metrics: [
        { ...metric('Opening margin', values[0], '%'), period: 'P1' }, metric('Latest margin', values.at(-1), '%'),
      ] } } }, 'dashboard', 'evidence');
    }
    if (theme === 'campaign-signal') {
      const paired = slides[5];
      slides[5] = pinE({ ...paired, title: 'Two placements to test', subtitle: 'Creative test plan', sourceReferences: [], design: {
        ...paired.design, material: { blocks: [
          block('primary', 'Morning commute', 'Test the primary poster near the morning route.'),
          block('alternative', 'Midday', 'Use the same headline and placement size at midday.'),
        ] },
      } }, 'options');
    }
  }
  return { ...source, slides };
}

export function stageEAtlas(options = {}) {
  const cache = new Map();
  function make(theme, type, family, values = {}, design = {}) {
    if (!cache.has(theme)) cache.set(theme, refinementPlan(theme, options));
    const base = cache.get(theme).slides.find((entry) => entry.type === type);
    const slide = { ...base, title: values.title ?? base.title, subtitle: values.subtitle ?? '',
      bodyContent: '', keyPoints: [], ...values, design: { ...base.design, ...design, slideId: randomUUID() } };
    return pinE(slide, family);
  }
  const sample = (type, family, values, design) => make('boardroom', type, family, values, design);
  const evidence = refinementPlan('data-intelligence', options).slides[7];
  const pairedOptions = [block('primary', 'Primary', 'Keep the current cohort intact.'), block('alternative', 'Alternative', 'Open the second site next quarter.')];
  const caseBlocks = [block('context', 'Context', 'Tools were far from the request desk.'),
    block('approach', 'Approach', 'A portable kit moved to the site.'), block('limitation', 'Limit', 'The pilot used one cohort.')];
  const table = { ...evidence.tableData, rows: evidence.tableData.rows.slice(0, 2) };
  const chart = { ...evidence.chartData, title: 'Repair rate' };
  const slides = [
    sample('title', 'statement', { title: 'Repair closer to home' }),
    sample('text', 'article', { title: 'A field briefing', bodyContent: 'Teams received and recorded requests at the service desk.',
      keyPoints: ['One cohort.', 'Four weeks of records.'] }),
    sample('text', 'columns', { title: 'Three checks', keyPoints: ['Confirm scope.', 'Check the log.', 'Report only observed results.'] }),
    make('dispatch', 'quote', 'quote', { title: 'An operating principle', bodyContent: 'Go where the work is.',
      subtitle: 'Synthetic briefing quotation' }),
    sample('image', 'figure', { title: 'Field fixture', bodyContent: 'The portable lamp sits beside the bench.' }),
    make('atelier', 'image', 'portrait', { title: 'Form and finish', subtitle: 'Fixture illustration' }, { asset: art('terra') }),
    make('cinematic', 'title', 'reveal', { title: 'After dark', subtitle: 'A light for the desk' }, { asset: art('halo') }),
    make('research-folio', 'image', 'diptych', { title: 'Two fixture treatments' }, {
      material: { second: { ...art('repair-lamp-mono'), caption: 'Monochrome treatment' }, caption: 'Color treatment',
        consistency: 'scientific-figure' },
    }),
    sample('table', 'product', { title: 'Fixture and log', tableData: table }, { asset: art('repair-lamp') }),
    make('venture', 'text', 'case', { title: 'One change in the field' }, { material: { blocks: caseBlocks } }),
    sample('comparison', 'pair', { title: 'Two operating conditions' }, { material: {
      blocks: [block('before', 'Before', 'Equipment stored at the depot.'), block('after', 'After', 'Equipment available at the same site.')],
    } }),
    sample('comparison', 'options', { title: 'Two rollout options' }, { material: { blocks: pairedOptions } }),
    sample('comparison', 'matrix', { title: 'Compare the logged values', tableData: table }),
    sample('metric', 'measure', { title: 'Repairs on the first visit' }),
    sample('metric', 'strip', { title: 'Latest counts' }, { metric: undefined, material: {
      metrics: [metric('Visits', 50), metric('Repair rate', 62, '%'), metric('Pilot cohorts', 1)],
    } }),
    sample('chart', 'plot', { title: 'The weekly repair rate', chartData: chart, bodyContent: 'The cohort stayed fixed.' }),
    make('data-intelligence', 'chart', 'dashboard', { title: 'The repair pulse', chartData: chart, tableData: table }, {
      material: { metrics: [metric('Visits', 50), metric('Share', 62, '%')] },
    }),
    make('data-intelligence', 'chart', 'evidence', { title: 'A view back to the log', chartData: chart, tableData: table }),
    make('swiss-grid', 'timeline', 'sequence', { title: 'Field sequence', keyPoints: ['Open pilot.', 'Check access.', 'Review the log.'] }),
    make('swiss-grid', 'process', 'rail', { title: 'Review the entries', keyPoints: ['Read.', 'Check.', 'Confirm.'] }),
    make('swiss-grid', 'timeline', 'alternating', { title: 'Four checks', keyPoints: ['Intake.', 'Access.', 'Log.', 'Review.'] }),
    sample('conclusion', 'register', { title: 'Decision and next check', bodyContent: 'Expand only after another review.',
      keyPoints: ['Test two locations.', 'Keep the current reporting basis.'] }),
    sample('appendix', 'reading', { title: 'Scope and qualifiers', tableData: undefined,
      bodyContent: 'One cohort, four weeks. Findings are illustrative.' }),
    sample('appendix', 'ledger', { title: 'Source ledger', bodyContent: 'Rows are listed in the original order.' }),
  ];
  return stageEPlan(slides, 'Stage E — editable family atlas');
}

export function stageEDense(options = {}, { accepted = false } = {}) {
  const source = refinementPlan('boardroom', options);
  const prose = Array.from({ length: 6 }, (_, n) =>
    `Check ${n + 1}. Keep each observation tied to the same visit log. Compare the complete row before counting it as a repair. Use the same definition throughout the sample; estimates are excluded.`).join('\r\n\r\n');
  const long = pinE({ ...source.slides[4], title: 'Keep the complete record', subtitle: 'Reading continuity',
    bodyContent: prose, sourceReferences: source.slides[7].sourceReferences }, 'article');
  const table = source.slides[8].tableData;
  const grid = pinE({ ...source.slides[8], title: 'Dense evidence register', tableData: { ...table,
    source: undefined,
    rows: Array.from({ length: 16 }, (_, n) => [`R${n + 1}`, String(38 + n), n % 2 ? '—' : `${20 + n}`]) } }, 'ledger');
  const mixed = pinE({ ...source.slides[7], title: 'Two units in one record', chartData: {
    ...source.slides[7].chartData, series: [...source.slides[7].chartData.series, { name: 'Visits', values: [20, 25, 35, 50] }],
  }, design: { ...source.slides[7].design, metric: undefined, evidence: {
    ...source.slides[7].design.evidence, units: [...source.slides[7].design.evidence.units, { series: 'Visits', unit: 'count' }],
  } } }, 'plot');
  const languages = ['長いタイトルを読みやすくするための資料', 'مراجعة سجل الزيارات', 'दस्तावेज़ की समीक्षा', '주간 서비스 기록'];
  let plan = stageEPlan([long, grid, mixed, ...languages.map((title) => pinE({
    ...source.slides[4], title, subtitle: '', bodyContent: title, keyPoints: [], design: { ...source.slides[4].design, slideId: randomUUID() },
  }, 'reading'))], 'Stage E — dense, evidence and scripts');
  if (accepted) {
    for (const title of [long.title, grid.title]) {
      const proposal = proposeContinuation(plan, plan.slides.findIndex((slide) => slide.title === title));
      if (!proposal.plan) throw new Error(proposal.reason);
      plan = proposal.plan;
    }
  }
  return plan;
}

export function stageEFallbacks(options = {}) {
  const cinematic = refinementPlan('cinematic', options);
  const board = refinementPlan('boardroom', options);
  const absent = pinE({ ...cinematic.slides[0], design: { ...cinematic.slides[0].design, asset: undefined, fontProfile: 'portable' } }, 'reveal');
  const unsupported = pinE({ ...board.slides[7], title: 'Saved scatter values',
    chartData: { ...board.slides[7].chartData, xValues: [1, 2, 4, 8] },
    design: { ...board.slides[7].design, metric: undefined },
  }, 'plot');
  const empty = pinE({ ...board.slides[5], title: 'Comparison pending', subtitle: '', keyPoints: [] }, 'pair');
  const titleBox = premiumRegistry.layout(board.slides[4].design.layout).overrides.title;
  const override = pinE({ ...board.slides[4], title: 'Read the source first',
    textPlacement: { title: { ...normalizeBox(titleBox), align: 'left' } },
  }, 'article');
  return stageEPlan([absent, unsupported, empty, override], 'Stage E — pinned fallbacks and portable type');
}

export function stageEFallbackPrior(plan) {
  return { ...plan, slides: plan.slides.map((slide) => slide.textPlacement ? {
    ...slide, design: { ...slide.design, policy: PREMIUM_POLICY,
      layout: { id: `${slide.design.theme.id}-${slide.type}`, version: 2 } },
  } : slide) };
}
