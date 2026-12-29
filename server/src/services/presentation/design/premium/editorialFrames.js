import { field, mark, place as p } from './layouts.js';
import { mono } from './packageFor.js';

const rule = (x, y, w, h, ink) => mark(p(x, y, w, h), ink, 'line');
const slab = (x, y, w, h, ink) => mark(p(x, y, w, h), ink);
const rust = '943C29';
const print = '242220';
const newsprint = 'F9F5EB';
const blue = '2D5B80';
const water = 'E8EFF4';
const ivory = 'FFFDF7';
const espresso = '2E231E';
const bronze = '785337';
const porcelain = 'F5EEE4';

const dispatch = {
  scales: [68, 57, 37, 16, 12, 10], leading: 1.03, display: 'Source Serif 4 28pt',
  frames: (g, full) => ({ roles: {
    title: {
      eyebrow: g(0, 8, .36, .24), folio: field(g(9, 3, .36, .26), 'right'),
      title: full(.82, 1.33), subtitle: field(p(6.99, 2.60, 2.42, .90), null, print, 19, 'display'),
      bodyContent: p(6.99, 3.61, 2.42, .66), pointRegion: null,
      hero: p(.55, 2.31, 6.12, 2.26), credit: p(.55, 4.66, 6.08, .24), requireHero: true,
      marks: [rule(.55, .68, 8.91, .015, print), rule(6.96, 2.37, 2.44, .024, rust)],
    },
    section: {
      eyebrow: p(5.09, .81, 4.37, .26), title: p(5.09, 1.56, 4.37, 1.82),
      subtitle: field(p(5.09, 3.53, 4.37, .42), null, null, 18, 'display'), bodyContent: p(5.09, 4.05, 4.37, .70),
      hero: p(0, .36, 4.72, 4.45), credit: p(.55, 4.90, 4.10, .23), requireHero: true, pointRegion: null,
      marks: [rule(5.10, 1.24, 4.35, .022, rust)], footer: p(5.10, 5.07, 4.33, .27),
    },
    text: {
      title: p(.55, 1.00, 5.43, 1.18), subtitle: field(p(6.22, 1.12, 3.21, 1.03), null, rust, 19, 'display'),
      bodyContent: p(.55, 2.55, 5.44, 2.29), pointRegion: p(6.26, 2.62, 3.06, 2.14), count: 2,
      marks: [rule(.55, .78, 8.9, .013, print), rule(.55, 2.37, 5.43, .015, rust),
        rule(6.12, 2.48, .013, 2.32, 'BBAC99')],
    },
    chart: {
      title: p(.55, 1.00, 3.41, 1.47), subtitle: p(.55, 2.58, 3.41, .64),
      'plot-label': p(4.20, 2.03, 5.24, .29), chart: p(4.20, 2.44, 5.24, 2.36),
      metric: field(p(.55, 3.42, 3.30, .89), null, rust, 59), metricLabel: p(.56, 4.40, 3.23, .57),
      marks: [rule(.55, .78, 8.9, .014, print), rule(4.22, 1.91, 5.19, .019, rust)],
    },
    image: {
      eyebrow: p(.56, .49, 4.81, .30), title: p(.56, 1.36, 3.87, 1.51),
      subtitle: field(p(.56, 2.98, 3.87, .56), null, rust, 17, 'display'),
      hero: p(4.73, .55, 5.27, 4.11), credit: field(p(4.74, 4.76, 4.68, .24), 'right'),
      bodyContent: p(.56, 3.69, 3.87, .62), pointRegion: p(.56, 4.40, 3.87, .51), count: 1,
      marks: [rule(.55, 1.06, 3.87, .016, print)],
    },
    conclusion: {
      background: 'EFE3D3', eyebrow: field(full(.65, .24), 'center'),
      title: field(full(1.44, 1.77), 'center', print, 66), subtitle: field(full(3.44, .46), 'center', rust, 20, 'display'),
      bodyContent: field(full(3.94, .31), 'center'), pointRegion: g(2, 8, 4.28, .70), count: 2,
      folio: field(g(10, 2, 4.72, .27), 'right'),
      marks: [rule(4.57, 3.29, .86, .019, rust)],
    },
  } }),
};

const research = {
  scales: [59, 51, 35, 16, 12, 10], leading: 1.07, display: 'Source Serif 4 28pt', evidence: mono,
  frames: (g, full) => ({ roles: {
    title: {
      eyebrow: field(full(.48, .27), 'left', ivory), folio: field(g(10, 2, .98, .26), 'right'),
      title: p(.56, 1.33, 5.22, 2.02), subtitle: p(.57, 3.63, 5.20, .65), bodyContent: p(.57, 4.36, 5.20, .53),
      hero: p(6.03, 1.48, 3.40, 2.86), credit: p(6.05, 4.46, 3.35, .26), requireHero: true, pointRegion: null,
      marks: [slab(0, 0, 10, .92, '222C34'), slab(5.90, 1.33, 3.67, 3.49, water), rule(.55, 3.47, 5.25, .018, blue)],
      overlaps: [['mark-1', 'eyebrow'], ['mark-2', 'hero'], ['mark-2', 'credit']],
    },
    section: {
      background: '222C34', ink: ivory, eyebrow: field(full(.56, .31), 'left', 'BFD3E7'),
      ordinal: field(g(9, 3, 1.01, 1.34), 'right', 'BFD3E7', 82, 'evidence'), title: g(0, 9, 1.48, 1.74),
      subtitle: g(0, 9, 3.58, .42), bodyContent: g(0, 9, 4.11, .67), pointRegion: null,
      marks: [rule(.55, 3.37, 8.90, .020, 'BFD3E7'), rule(7.27, 1.09, .014, 2.07, '7293AF')],
    },
    text: {
      title: g(0, 10, .80, 1.08), subtitle: g(0, 10, 1.98, .37), bodyContent: p(.75, 2.61, 5.18, 2.14),
      pointRegion: p(6.34, 2.60, 3.02, 2.16), count: 3, order: 'rows',
      marks: [slab(.55, 2.44, 5.59, 2.49, water), rule(6.35, 2.46, 3.03, .02, blue)], overlaps: [['mark-1', 'bodyContent']],
    },
    chart: {
      eyebrow: p(.56, .46, 8.40, .26), title: full(.85, .76), subtitle: full(1.69, .36),
      'plot-label': g(0, 8, 2.18, .31), chart: g(0, 8, 2.58, 2.32),
      metric: field(p(6.79, 2.74, 2.36, .90), null, blue, 52), metricLabel: p(6.79, 3.79, 2.25, .89),
      marks: [slab(6.59, 2.52, 2.87, 2.37, water), rule(.55, 2.10, 8.9, .014, blue)],
      overlaps: [['mark-1', 'metric-value'], ['mark-1', 'metric-label']],
    },
    image: {
      title: p(6.62, 1.04, 2.84, 1.42), eyebrow: p(6.62, .54, 2.84, .29), subtitle: p(6.62, 2.58, 2.84, .63),
      bodyContent: p(6.62, 3.33, 2.84, .90), pointRegion: p(6.62, 4.35, 2.84, .58), count: 1,
      hero: p(.76, 1.00, 5.40, 3.44), credit: p(.76, 4.56, 5.40, .25),
      marks: [slab(.55, .79, 5.82, 4.10, water), rule(.76, .61, 5.38, .018, blue)],
      overlaps: [['mark-1', 'hero'], ['mark-1', 'credit']],
    },
    conclusion: {
      title: g(0, 9, .87, 1.28), subtitle: field(g(0, 11, 2.23, .43), null, blue, 20, 'display'),
      bodyContent: g(0, 11, 2.80, .46), pointRegion: p(.80, 3.62, 8.36, 1.18), count: 3, order: 'columns',
      marks: [slab(.55, 3.44, 8.91, 1.48, water), rule(.55, 3.33, 8.91, .018, blue)],
      overlaps: [1, 2, 3].flatMap((i) => [['mark-1', `point-${i}`], ['mark-1', `index-${i}`]]),
    },
  } }),
};

const atelier = {
  scales: [71, 60, 39, 16, 11, 10], leading: 1.02, display: 'Bodoni Moda 48pt',
  frames: (g, full) => ({ roles: {
    title: {
      eyebrow: p(.69, .48, 5.72, .27), title: field(p(.69, 1.34, 5.72, 2.14), 'right'),
      subtitle: field(p(1.10, 3.83, 5.30, .67), 'right'), bodyContent: null, pointRegion: null,
      hero: p(6.78, .82, 2.52, 3.94), credit: field(p(6.45, 4.98, 2.85, .23), 'right'), requireHero: true,
      marks: [slab(6.59, .63, 2.90, 4.31, 'E5D4C2'), rule(.69, .97, 5.71, .012, bronze),
        rule(4.55, 3.62, 1.85, .011, bronze)],
      overlaps: [['mark-1', 'hero']],
    },
    section: {
      hero: p(.69, .34, 3.20, 4.28), credit: p(.69, 4.76, 3.18, .23), requireHero: true,
      eyebrow: field(p(4.40, .67, 4.88, .24), 'right'), title: field(p(4.40, 1.56, 4.88, 1.86), 'right'),
      subtitle: field(p(4.40, 3.60, 4.88, .42), 'right'), bodyContent: field(p(4.40, 4.12, 4.88, .69), 'right'),
      pointRegion: null, marks: [rule(4.41, 1.21, 4.88, .013, bronze)],
    },
    text: {
      eyebrow: field(full(.53, .24), 'center'), title: field(full(1.13, 1.18), 'center'),
      subtitle: field(full(2.45, .39), 'center'), bodyContent: g(1, 4, 3.16, 1.72),
      pointRegion: g(5, 2, 3.17, 1.72), count: 2,
      marks: [rule(4.45, 2.98, 1.1, .014, bronze), rule(6.02, 3.22, .01, 1.58, 'BD9F85')],
    },
    chart: {
      title: g(0, 7, .87, .92), subtitle: g(0, 7, 1.87, .33), 'plot-label': g(3, 5, 2.31, .32),
      chart: g(3, 5, 2.73, 2.17), metric: field(p(.77, 2.94, 2.74, .94), 'right', bronze, 55),
      metricLabel: field(p(.77, 3.97, 2.74, .78), 'right'),
      marks: [rule(.69, 2.25, 8.62, .012, bronze)],
    },
    image: {
      eyebrow: p(.69, .55, 3.66, .25), hero: p(4.69, .17, 5.31, 4.46), credit: field(p(5.42, 4.76, 3.85, .23), 'right'),
      title: field(p(.69, 1.23, 3.66, 1.62), 'right'), subtitle: field(p(.69, 2.99, 3.66, .36), 'right'),
      bodyContent: field(p(.69, 3.52, 3.66, .76), 'right'), pointRegion: p(.69, 4.39, 3.66, .49), count: 1,
      marks: [rule(.70, 1.01, 3.63, .013, bronze)],
    },
    conclusion: {
      background: espresso, ink: porcelain, eyebrow: field(p(4.64, .50, 4.64, .25), 'right', porcelain),
      title: field(p(4.64, 1.16, 4.64, 1.82), 'right', porcelain, 65),
      subtitle: field(p(4.64, 3.25, 4.64, .44), 'right', porcelain), bodyContent: null,
      pointRegion: p(4.64, 3.94, 4.64, .94), count: 2,
      hero: p(.68, .61, 3.53, 4.06), credit: field(p(.69, 4.80, 3.53, .23), 'left', porcelain), requireHero: true,
      marks: [rule(4.66, 3.08, 4.60, .013, 'BC9E82')],
    },
  } }),
};

export const editorialFrames = { dispatch, 'research-folio': research, atelier };
