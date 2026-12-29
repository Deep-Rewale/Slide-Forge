import { field, mark, place as p } from './layouts.js';
import { mono } from './packageFor.js';

const line = (x, y, w, h, ink) => mark(p(x, y, w, h), ink, 'line');
const block = (x, y, w, h, ink) => mark(p(x, y, w, h), ink);
const type = (x, y, w, h, points, ink, align, role) => field(p(x, y, w, h), align, ink, points, role);
const navy = '162334';
const paper = 'F5F4F0';
const softBlue = 'DBE4F2';
const black = '151515';
const red = 'C52223';
const teal = '007969';
const deep = '102A31';
const mint = '7DE3C7';
const chalk = 'EEF4FA';
const boundary = '26354B';
const amber = 'E9A15F';

const boardroom = {
  scales: [62, 53, 31, 17, 12, 10], leading: 1.06, evidence: mono,
  frames: (g) => ({ roles: {
    title: {
      eyebrow: type(.62, .42, 7.10, .31, 12, softBlue), title: type(.62, 1.27, 8.10, 2.03, 64, paper),
      subtitle: type(3.42, 3.76, 5.54, .66, 18), bodyContent: p(3.42, 4.49, 5.54, .48),
      ordinal: type(.62, 3.69, 2.12, 1.16, 69, navy, 'left', 'evidence'), pointRegion: null,
      marks: [block(0, 0, 10, 3.50, navy), block(8.84, 0, 1.16, 3.50, '385B90'),
        line(.62, .94, 7.94, .014, '7287A2'), line(2.98, 3.74, .016, 1.13, '92A2BA')],
      overlaps: [['mark-1', 'mark-2'], ['mark-1', 'mark-3'], ['mark-1', 'eyebrow'], ['mark-1', 'title']],
    },
    section: {
      eyebrow: p(3.66, .78, 5.84, .26), title: p(3.66, 1.62, 5.75, 1.87), subtitle: p(3.66, 3.70, 5.62, .38),
      bodyContent: p(3.66, 4.21, 5.58, .57), ordinal: type(.56, 1.75, 2.58, 1.42, 84, paper, 'center', 'evidence'),
      pointRegion: null, marks: [block(0, 0, 3.30, 4.90, navy), block(0, 4.90, 3.30, .725, '385B90'),
        line(3.67, 1.29, 5.75, .021, '385B90')],
      overlaps: [['mark-1', 'ordinal']],
    },
    text: {
      title: g(0, 9, .94, 1.12), subtitle: g(0, 9, 2.10, .33), bodyContent: g(0, 5, 2.83, 1.91),
      pointRegion: g(6, 6, 2.82, 2.00), count: 3, order: 'rows',
      marks: [line(.62, 2.62, 8.76, .016, navy), line(4.65, 2.81, .012, 1.98, 'BCC6D1')],
    },
    chart: {
      title: g(4, 8, .77, .94), subtitle: g(4, 8, 1.79, .36), 'plot-label': g(4, 8, 2.22, .30), chart: g(4, 8, 2.63, 2.31),
      metric: type(.72, 2.47, 2.52, .97, 59, paper), metricLabel: type(.76, 3.61, 2.36, .88, 15, paper),
      marks: [block(.50, 2.22, 2.89, 2.71, navy)], overlaps: [['mark-1', 'metric-value'], ['mark-1', 'metric-label']],
    },
    image: {
      title: g(0, 8, .87, 1.0), subtitle: g(0, 8, 1.91, .37), hero: g(0, 8, 2.39, 2.15), credit: g(0, 8, 4.65, .25),
      bodyContent: g(8, 4, 2.37, 1.28), pointRegion: g(8, 4, 3.78, 1.13), count: 2,
      marks: [line(6.40, 2.40, .014, 2.37, '385B90')],
    },
    conclusion: {
      eyebrow: type(.64, .46, 7.95, .26, 12, softBlue), title: type(.64, 1.08, 8.78, 1.27, 56, paper),
      subtitle: p(.64, 3.08, 2.88, .58), bodyContent: p(.64, 3.76, 2.87, 1.04),
      pointRegion: p(3.85, 3.16, 5.45, 1.63), count: 3, order: 'rows',
      marks: [block(0, 0, 10, 2.64, navy), line(3.84, 2.94, 5.48, .017, '385B90'), line(3.84, 4.88, 5.48, .013, '92A2BA')],
      overlaps: [['mark-1', 'eyebrow'], ['mark-1', 'title']],
    },
  } }),
};

const swiss = {
  scales: [70, 59, 34, 16, 12, 10], leading: 1.03,
  frames: (g, full, { top, bottom, bands }) => {
    const unit = (5.625 - top - bottom) / bands;
    const y = (n) => top + n * unit;
    return { roles: {
      title: {
        eyebrow: g(0, 6, y(0), .28), ordinal: field(g(9, 3, y(0), 1.34), 'right', red, 82, 'evidence'),
        title: g(0, 9, y(2), 2.15), subtitle: g(0, 8, y(5), .69), bodyContent: null, pointRegion: null,
        folio: field(g(9, 3, y(5), .30), 'right'),
        marks: [line(.48, y(1) + .60, 8.98, .024, black), line(7.36, y(2) + .10, .012, 2.30, 'BDBBB6'),
          ...[2, 3, 4].map((n) => line(7.48, y(n) + .24, 1.99, .014, n === 3 ? red : 'D8D7D2'))],
      },
      section: {
        eyebrow: g(5, 7, y(0), .27), title: g(5, 7, y(1), 1.92), subtitle: g(5, 7, y(4), .50),
        bodyContent: g(5, 7, y(5), .52), ordinal: field(g(0, 5, y(3), 1.60), 'left', red, 86, 'evidence'),
        pointRegion: null, marks: [line(.48, y(2) + .53, 3.35, .026, black), line(4.23, y(0), .012, 4.43, 'C4C3BD')],
      },
      text: {
        eyebrow: g(0, 6, y(0), .25), title: g(3, 9, y(1), 1.08), subtitle: g(3, 9, y(2) + .39, .37),
        ordinal: field(g(0, 3, y(1), .92), 'left', red, 43, 'evidence'),
        bodyContent: g(3, 5, y(3) + .15, 1.92), pointRegion: g(8, 4, y(3) + .15, 1.92), count: 2,
        marks: [line(.48, y(3), 9.04, .015, black)],
      },
      chart: {
        title: g(0, 8, y(1) - .23, .88), subtitle: g(8, 4, y(1) + .04, .59),
        'plot-label': g(0, 8, y(2) + .10, .32), chart: g(0, 8, y(3) - .26, 2.33),
        metric: field(g(8, 4, y(3) + .08, .90), 'left', red, 53, 'evidence'),
        metricLabel: g(8, 4, y(4) + .39, .90),
        marks: [line(.48, y(2) - .04, 9.04, .016, black), line(6.50, y(3) - .26, .014, 2.36, 'B2B1AE')],
      },
      image: {
        title: g(0, 5, y(1) - .12, 1.22), subtitle: g(0, 5, y(2) + .46, .36), bodyContent: g(0, 4, y(3) + .11, 1.04),
        pointRegion: g(0, 4, y(4) + .43, .91), count: 2,
        hero: g(5, 7, y(1) - .12, 3.20), credit: field(g(5, 7, y(5) + .27, .23), 'right'),
        marks: [line(.48, y(0) + .44, 9.04, .019, black)],
      },
      conclusion: {
        eyebrow: field(g(3, 9, y(0), .26), 'right'), title: g(3, 9, y(1) + .17, 1.63),
        subtitle: g(3, 9, y(3) + .40, .38), bodyContent: g(3, 9, y(4) + .02, .42),
        pointRegion: g(3, 9, y(5) - .23, .88), order: 'columns', count: 2,
        ordinal: type(.50, y(3) - .05, 1.82, 1.18, 65, 'FFFFFF', 'center', 'evidence'),
        marks: [block(0, 0, 2.57, 5.625, red), line(2.75, y(3) + .29, 6.75, .016, black)],
        overlaps: [['mark-1', 'ordinal']],
      },
    } };
  },
};

const data = {
  scales: [51, 51, 31, 16, 12, 10], leading: 1.06,
  frames: (g, full) => ({ roles: {
    title: {
      eyebrow: type(.64, .43, 8.30, .30, 12, 'F4F8F7'), title: g(0, 12, 1.10, 1.48), subtitle: g(6, 6, 3.08, .59),
      metric: type(.64, 3.03, 4.25, 1.14, 72, '006659', 'left', 'evidence'), metricLabel: p(.68, 4.31, 4.27, .59),
      bodyContent: g(6, 6, 3.80, 1.08), pointRegion: null,
      marks: [block(0, 0, 10, .90, deep), block(.48, 2.81, 4.49, 2.13, 'DCEFEB'),
        line(5.04, 2.82, .018, 2.11, teal), line(.49, 2.78, 9.01, .020, teal)],
      overlaps: [['mark-1', 'eyebrow'], ['mark-2', 'metric-value'], ['mark-2', 'metric-label']],
    },
    section: {
      eyebrow: g(0, 7, .72, .28), title: g(0, 8, 1.39, 1.77), subtitle: g(0, 7, 3.61, .38),
      bodyContent: g(0, 7, 4.10, .73), pointRegion: null, ordinal: type(7.41, 2.47, 2.08, 1.39, 79, 'F4F8F7', 'center', 'evidence'),
      marks: [block(7.27, 0, 2.73, 4.94, deep), line(.49, 3.32, 6.62, .022, teal), line(7.48, 4.04, 1.98, .011, '76A9A1')],
      overlaps: [['mark-1', 'ordinal'], ['mark-1', 'mark-3']],
    },
    text: {
      title: g(0, 10, .82, .88), subtitle: g(0, 10, 1.75, .36), bodyContent: g(0, 4, 2.48, 2.24),
      pointRegion: p(3.82, 2.53, 5.56, 2.29), order: 'rows', count: 3,
      marks: [block(3.56, 2.29, 6.00, 2.63, 'DCEFEB'), line(.49, 2.29, 2.79, .019, teal)],
      overlaps: [['mark-1', 'point-1'], ['mark-1', 'point-2'], ['mark-1', 'point-3'],
        ['mark-1', 'index-1'], ['mark-1', 'index-2'], ['mark-1', 'index-3']],
    },
    chart: {
      title: g(0, 9, .76, .80), subtitle: g(0, 9, 1.63, .33),
      'plot-label': p(.48, 2.03, 4.35, .30), chart: p(.48, 2.40, 4.35, 2.53),
      'ledger-label': p(5.10, 2.03, 4.41, .30), table: p(5.10, 2.40, 4.41, 2.53),
      marks: [line(.47, 1.97, 9.04, .016, teal)],
    },
    image: {
      title: g(0, 12, .80, .73), subtitle: g(0, 12, 1.64, .36), hero: g(0, 7, 2.19, 2.34), credit: g(0, 7, 4.64, .24),
      bodyContent: g(7, 5, 2.53, 1.08), pointRegion: g(7, 5, 3.73, 1.18), count: 2,
      marks: [line(5.82, 2.18, 3.67, .03, teal)],
    },
    conclusion: {
      eyebrow: field(full(.43, .28), 'right'), title: full(1.04, 1.13), subtitle: g(0, 5, 2.60, .39),
      bodyContent: g(0, 5, 3.29, 1.24), pointRegion: g(5, 7, 2.60, 2.17), count: 3, order: 'rows',
      marks: [line(.48, 2.33, 9.06, .019, teal), line(.48, 4.90, 9.06, .014, teal),
        line(4.21, 2.57, .014, 2.22, 'A2BFBB')],
    },
  } }),
};

const obsidian = {
  scales: [62, 54, 33, 16, 12, 10], leading: 1.07,
  frames: (g) => ({ roles: {
    title: {
      eyebrow: p(.57, .49, 4.78, .28), title: p(.57, 1.16, 5.64, 2.10), subtitle: p(.59, 3.62, 5.28, .72),
      bodyContent: p(.59, 4.44, 5.28, .49), pointRegion: null,
      ordinal: type(7.03, 1.72, 2.33, 1.42, 82, mint, 'center', 'evidence'),
      folio: type(6.77, 4.40, 2.92, .26, 12, chalk, 'right', 'evidence'),
      marks: [mark(p(6.21, .52, 3.64, 4.43), boundary, 'hexagon'), mark(p(6.61, 1.20, 2.85, 2.80), '192338', 'hexagon'),
        line(6.81, .71, 2.28, .018, mint), line(6.55, 4.23, 2.73, .014, '536A85')],
      overlaps: [['mark-1', 'mark-2'], ['mark-1', 'mark-3'], ['mark-1', 'mark-4'],
        ['mark-1', 'ordinal'], ['mark-2', 'ordinal'], ['mark-1', 'folio']],
    },
    section: {
      eyebrow: p(3.83, .58, 5.55, .26), title: p(3.83, 1.27, 5.50, 1.89), subtitle: p(3.83, 3.49, 5.44, .42),
      bodyContent: p(3.83, 4.06, 5.44, .63), ordinal: type(.66, 1.85, 2.58, 1.44, 86, mint, 'center', 'evidence'),
      pointRegion: null, marks: [block(.43, .45, 3.04, 4.43, '192338'), line(.59, 1.25, 2.72, .023, mint),
        line(.59, 3.49, 2.72, .012, '536A85'), block(.58, .62, .11, .11, mint), block(3.18, 4.58, .11, .11, mint)],
      overlaps: [['mark-1', 'ordinal'], ...[2, 3, 4, 5].map((i) => ['mark-1', `mark-${i}`])],
    },
    text: {
      title: g(0, 10, .79, 1.02), subtitle: g(0, 10, 1.88, .34),
      bodyContent: p(.77, 2.71, 3.17, 1.94), pointRegion: p(4.31, 2.65, 4.99, 2.17), count: 3, order: 'rows',
      marks: [block(.48, 2.40, 9.04, 2.49, '192338'), line(.74, 2.59, 3.21, .018, mint), line(4.15, 2.57, .016, 2.11, '536A85')],
      overlaps: [['mark-1', 'bodyContent'], ['mark-1', 'mark-2'], ['mark-1', 'mark-3'],
        ...[1, 2, 3].flatMap((i) => [['mark-1', `point-${i}`], ['mark-1', `index-${i}`]])],
    },
    chart: {
      title: g(0, 12, .85, .78), subtitle: g(0, 12, 1.71, .32), 'plot-label': g(0, 9, 2.17, .30),
      chart: g(0, 9, 2.57, 2.37), metric: type(7.52, 2.72, 1.78, .80, 45, mint, 'left', 'evidence'),
      metricLabel: p(7.52, 3.63, 1.78, 1.13), marks: [line(.50, 2.06, 8.98, .021, mint), line(7.35, 2.64, .016, 2.21, '536A85')],
    },
    image: {
      title: g(0, 12, .83, .81), subtitle: g(0, 12, 1.74, .30),
      hero: p(.69, 2.32, 5.45, 2.14), credit: p(.69, 4.59, 5.46, .22), bodyContent: p(6.60, 2.51, 2.78, 1.10),
      pointRegion: p(6.60, 3.75, 2.78, 1.05), count: 2,
      marks: [block(.51, 2.15, 5.87, 2.73, boundary), line(6.65, 2.32, 2.73, .023, mint)],
      overlaps: [['mark-1', 'hero'], ['mark-1', 'credit']],
    },
    conclusion: {
      eyebrow: p(.62, .48, 8.29, .26), title: p(.62, .98, 8.83, 1.36), subtitle: p(.74, 3.02, 3.00, .60),
      bodyContent: p(.74, 3.79, 3.00, .92), pointRegion: p(4.10, 3.06, 5.13, 1.70), count: 3, order: 'rows',
      marks: [block(.47, 2.67, 9.04, 2.28, '192338'), line(.72, 2.90, 3.24, .019, mint),
        line(3.88, 3.01, .016, 1.75, '536A85'), line(4.08, 2.90, 5.22, .019, '536A85')],
      overlaps: [['mark-1', 'subtitle'], ['mark-1', 'bodyContent'], ...[2, 3, 4].map((i) => ['mark-1', `mark-${i}`]),
        ...[1, 2, 3].flatMap((i) => [['mark-1', `point-${i}`], ['mark-1', `index-${i}`]])],
    },
  } }),
};

const cinema = {
  scales: [70, 62, 35, 18, 12, 10], leading: 1.05,
  frames: (g, full) => ({ roles: {
    title: {
      eyebrow: field(full(.28, .24), 'center'), title: field(p(.32, .61, 9.36, 1.06), 'center'),
      subtitle: field(full(4.87, .32), 'left'), bodyContent: null, pointRegion: null,
      hero: p(0, 0, 10, 5.625), requireHero: true, bleed: true, credit: field(g(4, 2, 5.18, .19), 'right'),
      marks: [block(0, 0, 10, 1.73, '10100F'), block(0, 4.79, 10, .835, '10100F')],
      overlaps: [['hero', 'mark-1'], ['hero', 'mark-2'], ...['eyebrow', 'title'].flatMap((slot) =>
        [['hero', slot], ['mark-1', slot]]), ...['subtitle', 'credit', 'footer', 'diagnostic'].flatMap((slot) =>
        [['hero', slot], ['mark-2', slot]])],
      footer: p(.52, 5.23, 5.20, .16),
    },
    section: {
      eyebrow: field(full(1.18, .30), 'center'), title: field(full(1.77, 1.86), 'center'),
      subtitle: field(full(4.01, .39), 'center'), bodyContent: field(full(4.48, .50), 'center'), pointRegion: null,
      marks: [line(4.62, 3.79, .76, .024, amber)],
    },
    text: {
      title: g(0, 5, 1.01, 1.55), subtitle: g(0, 5, 2.67, .39), bodyContent: g(0, 3, 3.48, 1.44),
      pointRegion: g(3, 3, 3.52, 1.37), count: 2, marks: [line(.53, 3.23, 8.94, .018, '5E4430')],
    },
    chart: {
      eyebrow: p(.67, .57, 3.38, .25), title: p(.67, 1.18, 3.40, 1.52), subtitle: p(.67, 2.78, 3.40, .70),
      'plot-label': p(4.25, 1.61, 5.10, .37), chart: p(4.25, 2.07, 5.10, 2.44),
      marks: [line(.68, 3.73, .90, .022, amber)],
    },
    image: {
      eyebrow: p(6.66, .56, 2.94, .28), title: p(6.66, 1.03, 2.94, 1.50), subtitle: p(6.66, 2.59, 2.94, .45),
      bodyContent: p(6.66, 3.17, 2.94, 1.02), pointRegion: p(6.66, 4.31, 2.94, .57), count: 1,
      hero: p(0, .46, 6.39, 4.19), credit: p(.52, 4.77, 5.55, .24),
    },
    conclusion: {
      eyebrow: p(.53, .57, 4.35, .26), title: p(.53, 1.19, 4.35, 2.00), subtitle: p(.53, 3.35, 4.35, .39),
      bodyContent: p(.53, 3.83, 4.35, .46), pointRegion: p(.53, 4.36, 4.35, .62), count: 2,
      hero: p(5.18, 0, 4.82, 4.87), credit: field(p(5.40, 4.99, 4.10, .22), 'right'), requireHero: true,
      marks: [line(.53, 1.01, 1.05, .019, amber)],
      footer: p(.53, 5.22, 8.94, .16),
    },
  }, reading: {
    title: field(full(1.62, 1.84), 'center', null, 60), eyebrow: field(full(.92, .28), 'center'),
    subtitle: field(full(3.78, .46), 'center'), bodyContent: g(0, 3, 4.33, .62),
    pointRegion: g(3, 3, 4.33, .62), count: 1, marks: [line(4.66, 3.59, .68, .022, amber)],
  } }),
};

export const strategyFrames = { boardroom, 'swiss-grid': swiss, 'data-intelligence': data, 'obsidian-systems': obsidian, cinematic: cinema };
