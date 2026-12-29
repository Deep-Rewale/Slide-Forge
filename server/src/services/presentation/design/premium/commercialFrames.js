import { field, mark, place as p } from './layouts.js';

const shape = (x, y, w, h, fill, geometry) => mark(p(x, y, w, h), fill, geometry);
const line = (x, y, w, h, fill) => shape(x, y, w, h, fill, 'line');
const navy = '17214B';
const cobalt = '2446C2';
const lime = 'DDF785';
const ice = 'F6F9FF';
const violet = 'CAA0F4';
const pine = '141026';
const cream = 'F9F2DE';
const popLime = 'D9F46A';
const coral = 'FF805C';
const plum = '241C35';
const peach = 'F5D5BF';
const signalBlue = '3556AA';
const nearWhite = 'FFFAF5';
const white = 'FFFFFF';

const venture = {
  scales: [66, 59, 35, 17, 12, 10], leading: 1.04,
  frames: (g, full) => ({ roles: {
    title: {
      background: navy, ink: ice, eyebrow: field(p(.48, .48, 5.78, .28), null, lime),
      title: p(.48, 1.20, 5.75, 2.65), subtitle: p(.48, 4.03, 5.75, .60), bodyContent: null, pointRegion: null,
      metric: field(p(6.98, 2.41, 2.46, .89), 'center', navy, 62), metricLabel: field(p(7.14, 3.41, 2.14, .77), 'center', navy),
      marks: [shape(6.49, .05, 3.51, 4.75, cobalt), shape(6.63, 1.31, 3.17, 3.51, lime, 'hexagon'),
        line(6.72, .78, 2.88, .019, '9BAEF8')],
      overlaps: [['mark-1', 'mark-2'], ['mark-1', 'mark-3'], ['mark-1', 'metric-value'], ['mark-1', 'metric-label'],
        ['mark-2', 'metric-value'], ['mark-2', 'metric-label']],
    },
    section: {
      background: lime, eyebrow: p(2.03, .57, 7.20, .28), title: p(2.03, 1.25, 7.20, 1.97),
      subtitle: p(2.11, 3.64, 7.04, .42), bodyContent: p(2.11, 4.17, 7.04, .57), pointRegion: null,
      ordinal: field(p(.12, 2.02, 1.46, 1.12), 'center', ice, 66),
      marks: [shape(0, 0, 1.66, 5.625, cobalt), line(2.11, 3.43, 6.96, .021, navy)],
      overlaps: [['mark-1', 'ordinal']],
    },
    text: {
      title: g(0, 10, .88, 1.18), subtitle: g(0, 10, 2.15, .34), bodyContent: g(0, 6, 2.81, 2.12),
      pointRegion: p(6.37, 2.79, 2.89, 2.04), count: 2, order: 'rows', pointInk: navy,
      marks: [shape(6.13, 2.61, 3.41, 2.34, lime), line(.48, 2.63, 5.40, .026, cobalt)],
      overlaps: [1, 2].flatMap((i) => [['mark-1', `point-${i}`], ['mark-1', `index-${i}`]]),
    },
    chart: {
      title: g(0, 10, .81, .83), subtitle: g(0, 10, 1.73, .36), 'plot-label': p(3.65, 2.20, 5.84, .32),
      chart: p(3.65, 2.60, 5.84, 2.33), metric: field(p(.56, 2.43, 2.94, 1.11), 'left', cobalt, 65),
      metricLabel: p(.56, 3.69, 2.89, 1.02), marks: [line(.48, 2.12, 9.03, .025, cobalt)],
    },
    image: {
      title: g(6, 4, 1.06, 1.28), eyebrow: g(6, 4, .55, .29), subtitle: g(6, 4, 2.43, .39),
      hero: p(.47, .52, 5.48, 4.03), credit: p(.47, 4.66, 5.48, .24),
      bodyContent: g(6, 4, 3.03, .93), pointRegion: g(6, 4, 4.09, .77), count: 1,
      marks: [line(6.18, 2.94, 3.31, .025, cobalt)],
    },
    conclusion: {
      background: cobalt, ink: ice, eyebrow: field(full(.44, .29), null, lime),
      title: g(0, 10, .90, 1.53), subtitle: g(0, 5, 2.60, .40), bodyContent: g(0, 5, 3.08, 1.46),
      pointRegion: p(5.31, 4.08, 3.96, .87), count: 2, order: 'rows', pointInk: navy,
      metric: field(p(5.31, 2.85, 3.95, .65), null, navy, 47), metricLabel: field(p(5.31, 3.59, 3.95, .39), null, navy, 14),
      marks: [shape(5.03, 2.65, 4.49, 2.38, lime)],
      overlaps: [['mark-1', 'metric-value'], ['mark-1', 'metric-label'],
        ...[1, 2].flatMap((i) => [['mark-1', `point-${i}`], ['mark-1', `index-${i}`]])],
    },
  } }),
};

const studio = {
  scales: [72, 68, 36, 17, 12, 10], leading: 1.02,
  frames: (g, full) => ({ roles: {
    title: {
      background: pine, ink: cream, eyebrow: field(p(.48, .52, 5.35, .27), null, popLime),
      title: p(.48, 1.04, 5.32, 2.95), subtitle: p(.48, 4.16, 5.27, .62), bodyContent: null, pointRegion: null,
      hero: p(6.24, .83, 3.14, 3.66), credit: field(p(5.94, 4.83, 3.45, .19), 'right'), requireHero: true,
      footer: p(.48, 5.06, 5.10, .24),
      marks: [shape(5.90, .56, 3.91, 4.23, violet, 'ellipse'), shape(5.86, 3.99, .49, .49, coral, 'diamond')],
      overlaps: [['mark-1', 'hero'], ['mark-1', 'mark-2'], ['mark-2', 'hero']],
    },
    section: {
      background: violet, eyebrow: p(.55, .60, 5.92, .26), title: p(.55, 1.46, 6.12, 2.20),
      subtitle: p(.55, 3.84, 5.55, .40), bodyContent: p(.55, 4.40, 5.55, .49), pointRegion: null,
      marks: [shape(7.66, 0, 2.34, 5.625, popLime),
        ...[.13, 1.20, 2.27, 3.34, 4.41].map((y) => shape(7.12, y, 1.05, 1.05, popLime, 'ellipse')),
        shape(8.72, 2.36, .90, .90, coral, 'diamond')],
      overlaps: [2, 3, 4, 5, 6, 7].map((i) => ['mark-1', `mark-${i}`]),
    },
    text: {
      title: g(0, 7, .90, 1.11), subtitle: g(0, 8, 2.10, .36), bodyContent: p(.72, 2.88, 5.21, 1.81),
      pointRegion: p(6.39, 2.89, 3.0, 1.96), count: 2,
      marks: [shape(.48, 2.66, 5.71, 2.23, 'EFE4FE'), shape(8.91, 1.36, .47, .47, coral, 'diamond')],
      overlaps: [['mark-1', 'bodyContent']],
    },
    chart: {
      title: p(.48, .88, 9.04, .83), subtitle: p(.48, 1.78, 9.04, .35), 'plot-label': p(3.73, 2.23, 5.75, .30),
      chart: p(3.73, 2.66, 5.75, 2.16), metric: field(p(.76, 2.82, 2.38, .84), 'left', pine, 58),
      metricLabel: field(p(.76, 3.83, 2.41, .82), 'left', pine),
      marks: [shape(.49, 2.60, 2.90, 2.15, violet), line(3.77, 2.59, 5.65, .022, '694490')],
      overlaps: [['mark-1', 'metric-value'], ['mark-1', 'metric-label']],
    },
    image: {
      title: p(6.58, 1.02, 2.89, 1.37), eyebrow: p(6.58, .52, 2.89, .26), subtitle: p(6.58, 2.47, 2.89, .46),
      hero: p(.69, .75, 5.53, 3.79), credit: p(.69, 4.64, 5.53, .25), bodyContent: p(6.58, 3.10, 2.89, .96),
      pointRegion: p(6.58, 4.18, 2.89, .65), count: 1,
      marks: [shape(.49, .48, 5.95, 4.43, violet, 'hexagon'), shape(5.82, 4.13, .57, .57, coral, 'diamond')],
      overlaps: [['mark-1', 'hero'], ['mark-1', 'credit'], ['mark-1', 'mark-2'], ['mark-2', 'hero'], ['mark-2', 'credit']],
    },
    conclusion: {
      background: popLime, eyebrow: p(4.05, .56, 5.65, .26), title: p(4.05, 1.14, 5.48, 1.96),
      subtitle: p(4.05, 3.28, 5.48, .39), bodyContent: p(4.05, 3.77, 5.48, .43),
      pointRegion: p(4.05, 4.30, 5.48, .63), count: 2,
      hero: p(.57, 1.14, 3.11, 3.02), credit: p(.57, 4.41, 3.11, .23), requireHero: true,
      marks: [shape(.24, .87, 3.67, 3.57, violet, 'ellipse'),
        shape(3.37, 3.88, .44, .44, coral, 'diamond')],
      overlaps: [['mark-1', 'hero'], ['mark-1', 'credit'], ['mark-1', 'mark-2'], ['mark-2', 'hero']],
    },
  } }),
};

const campaign = {
  scales: [64, 56, 36, 16, 12, 10], leading: 1.05,
  frames: (g, full) => ({ roles: {
    title: {
      eyebrow: p(4.58, .52, 4.85, .31), title: p(4.58, 1.15, 4.85, 2.63),
      subtitle: p(4.58, 4.02, 4.85, .68), bodyContent: null, pointRegion: null,
      hero: p(0, .48, 4.31, 4.21), credit: p(.55, 4.80, 3.74, .24), requireHero: true,
      marks: [shape(4.34, 3.92, 5.66, 1.03, peach), line(4.60, .96, 4.82, .024, signalBlue),
        shape(9.46, 3.47, .47, .43, 'B94537', 'triangle')],
      overlaps: [['mark-1', 'subtitle']],
    },
    section: {
      background: plum, ink: nearWhite, eyebrow: field(p(.55, .57, 6.62, .28), null, peach),
      title: p(.55, 1.32, 6.49, 2.0), subtitle: p(.55, 3.58, 6.41, .43), bodyContent: p(.55, 4.11, 6.41, .65),
      ordinal: field(p(7.62, 2.37, 1.97, 1.19), 'center', plum, 76), pointRegion: null,
      marks: [shape(7.37, .30, 2.63, 4.65, peach), shape(7.76, .77, 1.77, 1.11, 'B94537', 'triangle'),
        line(.56, 3.42, 2.42, .021, peach)],
      overlaps: [['mark-1', 'ordinal'], ['mark-1', 'mark-2']],
    },
    text: {
      title: g(0, 8, .91, 1.13), subtitle: g(0, 7, 2.11, .32),
      bodyContent: g(0, 7, 2.75, 2.05), pointRegion: p(6.02, 2.19, 3.25, 2.65), count: 2, order: 'rows', pointInk: white,
      marks: [shape(5.76, 2.03, 3.72, 2.91, signalBlue), line(.54, 2.60, 4.97, .022, 'B94537')],
      overlaps: [1, 2].flatMap((i) => [['mark-1', `point-${i}`], ['mark-1', `index-${i}`]]),
    },
    chart: {
      title: g(0, 12, .89, .76), subtitle: g(0, 12, 1.74, .33),
      'plot-label': g(0, 8, 2.26, .30), chart: g(0, 8, 2.66, 2.23),
      metric: field(p(7.14, 2.79, 2.24, .90), 'left', plum, 52), metricLabel: field(p(7.14, 3.83, 2.23, .93), 'left', plum),
      marks: [shape(6.85, 2.59, 2.67, 2.32, peach), shape(8.94, 2.01, .53, .45, 'B94537', 'triangle'),
        line(.53, 2.16, 8.27, .022, signalBlue)],
      overlaps: [['mark-1', 'metric-value'], ['mark-1', 'metric-label']],
    },
    image: {
      title: g(0, 11, .80, .89), subtitle: field(p(.71, 2.89, 2.62, .61), null, plum, 18),
      hero: p(3.62, 1.97, 5.84, 2.60), credit: field(p(3.65, 4.73, 5.79, .23), 'right'),
      bodyContent: p(.71, 3.56, 2.62, .69), pointRegion: p(.71, 4.31, 2.62, .64), count: 2,
      marks: [shape(.47, 1.97, 3.08, 3.00, peach), shape(.71, 2.20, .55, .50, 'B94537', 'triangle')],
      overlaps: [['mark-1', 'mark-2'], ['mark-1', 'subtitle'], ['mark-1', 'bodyContent'], ['mark-1', 'point-1'], ['mark-1', 'point-2']],
    },
    conclusion: {
      background: nearWhite, eyebrow: p(.55, .53, 8.23, .28), title: p(.55, 1.13, 8.89, 1.53),
      subtitle: p(.55, 3.04, 3.03, .60), bodyContent: p(.55, 3.77, 3.03, 1.14),
      pointRegion: p(3.99, 3.21, 5.27, 1.61), count: 2, order: 'rows', pointInk: nearWhite,
      marks: [shape(3.76, 2.94, 6.24, 2.03, plum), shape(8.99, .36, .50, .46, 'B94537', 'triangle'),
        line(.55, 2.80, 3.0, .023, signalBlue)],
      overlaps: [1, 2].flatMap((i) => [['mark-1', `point-${i}`], ['mark-1', `index-${i}`]]),
    },
  } }),
};

export const commercialFrames = { venture, 'studio-pop': studio, 'campaign-signal': campaign };
