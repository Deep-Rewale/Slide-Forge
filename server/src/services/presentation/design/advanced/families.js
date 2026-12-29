import { columns, place as box } from '../premium/layouts.js';

const text = (name, area, options = {}) => ({ name, kind: 'text', required: name === 'title', box: area, ...options });
const mark = (name, area, fill, geometry = 'line') => ({ name, kind: 'shape', required: false, box: area, mark: { fill, geometry } });
const item = (name, kind, area, required = false) => ({ name, kind, required, box: area });
const narrative = ['text', 'executive-summary', 'conclusion', 'appendix'];
const sequence = ['agenda', 'timeline', 'process'];
const imagery = ['image', 'title', 'text', 'section', 'conclusion'];

const family = (label, rhythm, types, requirements, make, extra = {}) =>
  ({ label, rhythm, types, requirements, make, ...extra });

export const families = {
  statement: family('Display statement', 'statement', ['title', 'section', ...narrative], ['short-title'], ({
    area, full, signal, traits,
  }) => ({
    slots: [
      text('title', area(traits.offset, 1.32, .99 - traits.offset, 1.91), { points: traits.poster, align: traits.center ? 'center' : 'left' }),
      text('subtitle', area(traits.offset, 3.40, .99 - traits.offset, .55), { align: traits.center ? 'center' : 'left' }),
      text('flow', full(4.05, .86)), mark('mark-1', area(traits.offset, 1.04, .17, .027), signal),
    ],
  })),
  article: family('Article and margin notes', 'split-text', narrative, ['body', 'regions'], ({
    header, split, full, signal, traits,
  }) => {
    const [main, side, divider] = split(traits.article, 2.10, 2.80, traits.reverse);
    return { slots: [...header, text('bodyContent', main),
      text('flow', side), mark('mark-1', divider, signal), mark('mark-2', full(1.99, .016), signal)] };
  }),
  columns: family('Three-part editorial spread', 'three-regions', ['text', 'executive-summary', 'agenda', 'process'], ['three-regions'], ({
    header, area, full, signal,
  }) => ({
    slots: [...header, text('bodyContent', full(1.91, .50)),
      ...[0, 1, 2].flatMap((n) => [
        mark(`mark-${n + 1}`, area(n / 3, 2.68, .30, .022), signal),
        text(`region-${n + 1}`, area(n / 3, 2.84, .30, 1.98)),
      ])],
  })),
  quote: family('Quotation and commentary', 'statement', ['quote'], ['body'], ({ area, full, signal, traits }) => ({
    slots: [
      text('title', full(.75, .76)), text('bodyContent', area(traits.offset, 1.75, .98 - traits.offset, 1.88),
        { points: traits.serif ? 34 : 32, faceRole: 'display' }),
      text('subtitle', area(traits.offset, 3.78, .98 - traits.offset, .38)),
      mark('mark-1', area(0, 1.70, .10, .025), signal), text('flow', full(4.29, .65)),
    ],
  })),
  figure: family('Figure and reading rail', 'image-split', imagery, ['picture'], ({ full, split, signal, traits }) => {
    const [hero, rail, divider] = split(traits.figure, .56, 4.03, traits.reverse);
    const inRail = (y, h) => box(rail.x, y, rail.w, h);
    return { slots: [
      item('hero', 'image', hero, true), text('credit', box(hero.x, 4.68, hero.w, .24)),
      text('title', inRail(.82, 1.16)), text('subtitle', inRail(2.10, .62)),
      text('bodyContent', inRail(2.84, .91)), text('flow', inRail(3.87, 1.04)),
      mark('mark-1', divider, signal),
    ], eyebrow: box(rail.x, .49, rail.w, .25), footer: full(5.02, .27) };
  }),
  portrait: family('Portrait plate and annotation', 'image-portrait', ['image', 'title', 'section', 'conclusion'], ['picture'], ({
    area, signal, traits,
  }) => {
    const right = !traits.reverse;
    const hero = area(right ? .68 : .03, .58, .30, 4.06);
    const lead = (y, h) => area(right ? .03 : .38, y, .56, h);
    const edge = box(hero.x - .14, .43, .024, 4.27);
    return { slots: [text('title', lead(1.18, 1.57), { points: traits.poster - 10 }),
      text('subtitle', lead(2.90, .47)), text('bodyContent', lead(3.50, .59)), text('flow', lead(4.22, .70)),
      item('hero', 'image', hero, true), text('credit', box(hero.x, 4.72, hero.w, .26)),
      mark('mark-1', edge, signal)], eyebrow: lead(.60, .25) };
  }),
  reveal: family('Protected full-bleed scene', 'image-bleed', ['title', 'section', 'image', 'conclusion'], ['picture'], ({
    full, area, background, signal, traits,
  }) => {
    const [head, tail, credit, subtitle, footer] = [box(0, 0, 10, 1.78), box(0, 4.34, 10, 1.285),
      area(.55, 4.72, .45, .24), area(0, 4.50, .51, .55), full(5.10, .27)];
    return { slots: [
      item('hero', 'image', box(0, 0, 10, 5.625), true),
      mark('mark-1', head, background, 'rect'), mark('mark-2', tail, background, 'rect'),
      text('title', full(.60, 1.08), { points: traits.poster, align: 'center' }),
      text('subtitle', subtitle), text('credit', credit, { align: 'right' }),
      mark('mark-3', area(.90, 4.48, .10, .020), signal),
    ], overlaps: [
      ...['mark-1', 'mark-2', 'mark-3', 'title', 'subtitle', 'eyebrow', 'credit', 'footer', 'diagnostic']
        .map((name) => ['hero', name]),
      ...['title', 'eyebrow'].map((name) => ['mark-1', name]),
      ...['mark-3', 'subtitle', 'credit', 'footer', 'diagnostic'].map((name) => ['mark-2', name]),
    ], bleed: ['hero'], eyebrow: full(.27, .24), footer };
  }),
  diptych: family('Matched image diptych', 'paired-images', ['comparison', 'image', 'text'], ['picture', 'second-picture'], ({
    header, area, full, signal, traits,
  }) => {
    const first = traits.specimen ? .56 : .48;
    const x2 = first + .04;
    return { slots: [...header, item('hero', 'image', area(0, 2.00, first, 2.12), true),
      item('hero-secondary', 'image', area(x2, 2.00, 1 - x2, 2.12), true),
      text('credit', area(0, 4.19, first, .48)), text('credit-secondary', area(x2, 4.19, 1 - x2, .48)),
      text('flow', full(4.76, .23)), mark('mark-1', full(1.89, .018), signal)] };
  }),
  product: family('Product detail and specifications', 'image-and-ledger', ['image', 'table', 'text', 'appendix'], ['picture', 'table'], ({
    header, area, full, signal, traits,
  }) => {
    const first = traits.reverse ? .55 : .39;
    const left = (y, h) => area(0, y, first, h);
    const right = (y, h) => area(first + .04, y, .96 - first, h);
    const media = traits.reverse ? right : left;
    const evidence = traits.reverse ? left : right;
    return { slots: [...header, item('hero', 'image', media(2.05, 2.38), true),
      text('credit', media(4.55, .40)), item('table', 'table', evidence(2.05, 2.76), true),
      mark('mark-1', full(1.93, .021), signal)] };
  }),
  case: family('Context, approach and outcome', 'case-stages', narrative, ['case-roles'], ({ header, area, full, signal }) => ({
    slots: [...header, text('bodyContent', full(1.91, .54)),
      ...[0, 1, 2].flatMap((n) => [
        mark(`mark-${n + 1}`, area(n * .34, 2.54 + n * .22, .30, .025), signal),
        text(`region-${n + 1}`, area(n * .34, 2.70 + n * .22, .30, 1.75 - n * .14)),
      ])],
  })),
  pair: family('Matched alternatives', 'matched-pair', ['comparison'], ['pair-roles'], ({ header, area, full, signal }) => ({
    slots: [...header, text('bodyContent', full(1.91, .63)),
      text('region-1', area(0, 2.83, .47, 2.10)), text('region-2', area(.53, 2.83, .47, 2.10)),
      mark('mark-1', area(0, 2.66, .47, .018), signal), mark('mark-2', area(.53, 2.66, .47, .018), signal)],
  })),
  options: family('Primary option and alternative', 'asymmetric-pair', ['comparison', 'executive-summary'], ['decision-roles'], ({
    header, area, full, signal, traits,
  }) => ({
    slots: [...header, text('bodyContent', full(1.91, .55)),
      text('region-1', area(0, 2.78, .59, 2.08)), text('region-2', area(.66, 3.02, .34, 1.77)),
      mark('mark-1', area(0, 2.61, .59, .036), signal),
      mark('mark-2', area(.66, 2.85, .34, .014), signal),
      mark('mark-3', area(.61, 2.59, .004, 2.24), traits.soft ?? signal)],
  })),
  matrix: family('Comparison and criteria ledger', 'matrix', ['comparison', 'table', 'appendix'], ['matrix'], ({
    header, full, signal,
  }) => ({
    slots: [...header, text('bodyContent', full(1.91, .45)), item('table', 'table', full(2.51, 2.40), true),
      mark('mark-1', full(2.42, .019), signal)],
  })),
  measure: family('Hero measure with commentary', 'isolated-metric', ['metric', 'executive-summary', 'conclusion'], ['metric'], ({
    header, area, full, traits, signal,
  }) => ({
    slots: [...header, text('metric-value', area(0, 2.03, .55, 1.35), { points: traits.poster + 7 }),
      text('metric-label', area(0, 3.45, .53, .57)), text('bodyContent', area(.59, 2.10, .41, 1.48)),
      text('flow', area(.59, 3.73, .41, 1.20)), mark('mark-1', full(1.93, .018), signal)],
  })),
  strip: family('Aligned KPI strip', 'metric-strip', ['metric', 'executive-summary', 'conclusion'], ['metric-group'], ({
    header, area, full, signal,
  }) => ({
    slots: [...header, text('bodyContent', full(1.86, .63)), item('metrics', 'text', full(2.64, 1.33)),
      text('flow', full(4.08, .85)), mark('mark-1', area(0, 2.50, 1, .024), signal)],
  })),
  plot: family('Plot and interpretation rail', 'plot-rail', ['chart'], ['chart'], ({
    header, area, full, signal, traits,
  }) => {
    const width = traits.plot;
    return { slots: [...header, text('plot-label', area(0, 1.98, width, .30)),
      item('chart', 'chart', area(0, 2.40, width, 2.51), true),
      text('bodyContent', area(width + .04, 2.04, .96 - width, 1.03)),
      text('metric-value', area(width + .04, 3.17, .96 - width, .71), { points: 44 }),
      text('metric-label', area(width + .04, 3.98, .96 - width, .72)),
      text('flow', area(width + .04, 3.16, .96 - width, 1.73)),
      mark('mark-1', full(1.89, .019), signal)], alternate: [['flow', 'metric-value', 'metric-label']] };
  }, { fallback: 'ledger' }),
  dashboard: family('KPI, plot and source ledger', 'dashboard', ['chart', 'executive-summary'], ['chart', 'table', 'metric-group'], ({
    header, area, full, signal,
  }) => ({
    slots: [...header, item('metrics', 'text', full(1.84, 1.06)),
      text('plot-label', area(0, 2.99, .49, .28)), text('ledger-label', area(.53, 2.99, .47, .28)),
      item('chart', 'chart', area(0, 3.37, .49, 1.58), true), item('table', 'table', area(.53, 3.37, .47, 1.58), true),
      mark('mark-1', full(2.94, .016), signal)],
  }), { fallback: 'reading' }),
  evidence: family('Plot and aligned ledger', 'matched-evidence', ['chart'], ['chart', 'table'], ({
    header, area, full, signal,
  }) => ({
    slots: [...header, text('plot-label', area(0, 2.11, .54, .30)), text('ledger-label', area(.57, 2.11, .43, .30)),
      item('chart', 'chart', area(0, 2.54, .54, 2.35), true), item('table', 'table', area(.57, 2.54, .43, 2.35), true),
      mark('mark-1', full(2.01, .019), signal)],
  }), { fallback: 'ledger' }),
  sequence: family('Horizontal milestone sequence', 'sequence-horizontal', sequence, ['short-sequence'], ({ header, full, signal }) => ({
    slots: [...header, text('bodyContent', full(1.83, .66)), item('sequence', 'text', full(2.84, 1.87))],
    sequence: 'horizontal', marksForSequence: signal,
  })),
  rail: family('Vertical register', 'sequence-vertical', [...sequence, 'conclusion', 'executive-summary'], ['regions'], ({
    header, area, full, signal,
  }) => ({
    slots: [...header, text('bodyContent', area(0, 2.18, .31, 2.54)), item('sequence', 'text', area(.36, 2.14, .64, 2.76)),
      mark('mark-1', full(1.94, .017), signal)], sequence: 'vertical', marksForSequence: signal,
  })),
  alternating: family('Alternating sequence', 'sequence-offset', ['timeline', 'process'], ['short-sequence'], ({ header, full, signal }) => ({
    slots: [...header, text('bodyContent', full(1.85, .48)), item('sequence', 'text', full(2.51, 2.38))],
    sequence: 'alternating', marksForSequence: signal,
  })),
  register: family('Decision and follow-through', 'register', ['conclusion', 'executive-summary', 'appendix'], ['regions'], ({
    header, area, full, signal, traits,
  }) => ({
    slots: [...header, text('bodyContent', full(1.94, .77)), text('flow', area(traits.offset, 2.94, .98 - traits.offset, 2.00)),
      mark('mark-1', full(2.79, .025), signal)],
  })),
  reading: family('Wide reading and reflow', 'reading', [
    'title', 'agenda', 'section', 'executive-summary', 'text', 'comparison', 'metric', 'chart', 'table',
    'timeline', 'process', 'quote', 'image', 'conclusion', 'appendix',
  ], [], ({ header, full, signal }) => ({
    slots: [...header, text('flow', full(1.96, 2.95)), mark('mark-1', full(1.89, .014), signal)],
  }), { terminal: true }),
  ledger: family('Full-width native ledger', 'ledger', ['chart', 'table', 'appendix'], ['ledger'], ({
    header, full, signal,
  }) => ({
    slots: [...header, text('bodyContent', full(1.85, .48)), item('table', 'table', full(2.41, 2.54), true),
      mark('mark-1', full(2.34, .016), signal)],
  }), { fallback: 'reading' }),
};

export function framesFor(family, theme, traits) {
  const g = columns(theme.grid);
  const w = g(0, theme.grid.columns, 0, 1).w;
  const full = (y, h) => box(theme.grid.side, y, w, h);
  const area = (x, y, width, h) => box(theme.grid.side + x * w, y, width * w, h);
  const { background, ink, accent, secondary } = theme.color;
  const header = [text('title', full(.74, .76)), text('subtitle', full(1.55, .30))];
  function split(ratio, y, h, reverse) {
    const a = area(reverse ? 1 - ratio : 0, y, ratio, h);
    const b = area(reverse ? 0 : ratio + .042, y, .958 - ratio, h);
    const divider = area(reverse ? .978 - ratio : ratio + .018, y, .002, h);
    return [a, b, divider];
  }
  const frames = family.make({ area, full, split, header, signal: accent, background, traits });
  const slots = [
    text('eyebrow', frames.eyebrow ?? full(.37, .25)),
    ...frames.slots,
    text('footer', frames.footer ?? full(5.04, .28)),
    text('diagnostic', full(5.37, .22)),
  ];
  return { ...frames, slots, surface: { background, ink, secondary, signal: accent } };
}
