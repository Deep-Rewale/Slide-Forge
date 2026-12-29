import { createDesignRegistry, DESIGN_CANVAS } from '../designRegistry.js';
import { field, labels, mark, place } from './layouts.js';
import { packageFor, sans, mono } from './packageFor.js';
import { narrativePackages } from './narrativePackages.js';
import { expressivePackages } from './expressivePackages.js';
import { refinePackage } from './refinement.js';
const W = DESIGN_CANVAS.width;
const H = DESIGN_CANVAS.height;

const boardroom = packageFor({
  id: 'boardroom', name: 'Boardroom', purpose: 'Board decisions, operating reports and strategic proposals.',
  palette: ['F5F4F0', '162334', '385B90', '536172', 'FFFFFF'],
  type: [sans('Manrope'), 'Inter'], scale: [40, 34, 26, 16, 12, 10], spacing: [.10, .20, .40, .60],
  grid: [12, .62, .48, .42, .18], budget: [85, 6, 5], chartStyle: ['C6CED7', '385B90', '536172'], tableStyle: ['BCC6D1', 'E8ECF1'],
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'Operating committee / brief', agenda: 'Decision queue', section: 'Decision chapter',
    'executive-summary': 'Recommendation', chart: 'Decision evidence', table: 'Operating ledger', conclusion: 'Decision register' }),
  roles: {
    title: { title: g(0, 8, 1.20, 1.67), subtitle: g(8, 4, 1.94, 0.87), bodyContent: g(8, 4, 2.93, 0.83),
      pointRegion: g(0, 7, 3.27, 1.35), count: 2, marks: [
        rule(full(.91, .014), '536172'), rule(place(g(8, 1, 0, 1).x - .15, 1.21, .015, 2.89)),
      ] },
    section: { eyebrow: g(4, 8, 1.47, .25), title: g(4, 8, 2.04, 1.19), subtitle: g(4, 8, 3.25, .40),
      ordinal: field(g(0, 4, 1.93, 1.4), 'center', 'FFFFFF', 76), bodyContent: g(4, 8, 3.73, .47),
      pointRegion: null, marks: [mark(place(0, 0, 3.45, 4.95), '162334')], overlaps: [['mark-1', 'ordinal']] },
    'executive-summary': { bodyContent: g(0, 4, 1.99, 2.40), pointRegion: g(4, 8, 1.99, 2.68), count: 3, order: 'rows',
      marks: [rule(place(g(4, 1, 0, 1).x - .11, 2.00, .012, 2.66))] },
    text: { bodyContent: g(0, 5, 2.05, 2.57), pointRegion: g(5, 7, 2.05, 2.57), count: 3, order: 'rows',
      marks: [rule(full(1.84, .011), 'BCC6D1')] },
    chart: { 'plot-label': g(4, 8, 1.87, .31), chart: g(4, 8, 2.24, 2.60), metric: g(0, 4, 2.37, 0.91),
      metricLabel: g(0, 4, 3.37, .67), marks: [rule(place(g(4, 1, 0, 1).x - .1, 2.24, .017, 2.6))] },
    image: { hero: g(5, 7, 1.95, 2.55), credit: field(g(5, 7, 4.58, .25), 'right'),
      bodyContent: g(0, 5, 2.05, 1.42), pointRegion: g(0, 5, 3.53, 1.27), count: 2 },
    conclusion: { title: g(0, 10, .96, 1.02), subtitle: full(2.06, .36), bodyContent: full(2.52, .42),
      pointRegion: full(3.09, 1.70), count: 3, order: 'rows', marks: [rule(full(2.97, .014), '536172')] },
  },
}));

const swiss = packageFor({
  id: 'swiss-grid', name: 'Swiss Grid', purpose: 'Modular professional briefings and technical explanations.',
  palette: ['FAFAF7', '151515', 'C52223', '545454', 'FAFAF7'], type: [sans('Inter'), 'Inter', mono],
  scale: [49, 42, 28, 16, 11, 10], spacing: [.10, .20, .40, .60], grid: [12, .48, .44, .42, .14, 6],
  budget: [75, 7, 6], chartStyle: ['DDDCD8', '333333', 'C52223'], tableStyle: ['C4C3BD', 'FAFAF7'],
}, ({ theme, g, full, rule }) => {
  const { top, bottom, bands } = theme.grid;
  const band = (index) => top + index * (H - top - bottom) / bands;
  const grid = Array.from({ length: 6 }, (_, i) => [
    rule(place(g(7, 1, 0, 1).x + .59 * i, .66, .008, 2.958), 'DDDCD8'),
    rule(place(g(7, 1, 0, 1).x, .66 + .59 * i, 2.958, .008), 'DDDCD8'),
  ]).flat();
  const cross = grid.flatMap((_, i) => i % 2 === 0 ? grid.flatMap((_, j) =>
    j % 2 !== 0 ? [[`mark-${i + 1}`, `mark-${j + 1}`]] : []) : []);
  return {
    labels: labels({ title: 'Module / service design', agenda: 'Index', section: 'Module', text: 'Briefing note',
      chart: 'Measure', table: 'Register', timeline: 'Date index', conclusion: 'Proposition' }),
    roles: {
      title: { eyebrow: g(0, 6, .44, .25), title: g(0, 7, 1.41, 1.72), subtitle: g(0, 6, 3.40, .63), bodyContent: g(0, 6, 4.18, .49),
        pointRegion: null, marks: [...grid, mark(place(8.59, 1.09, .34, .34), 'C52223', 'ellipse')], overlaps: cross },
      section: { eyebrow: g(6, 6, 1.07, .25), title: g(6, 6, 1.76, 1.52), subtitle: g(6, 6, 3.32, .53),
        ordinal: field(g(0, 5, 1.72, 1.53), 'left', 'C52223', 86), bodyContent: g(6, 6, 4.01, .63),
        pointRegion: null, marks: [rule(g(6, 6, 1.55, .011), '151515')] },
      text: { title: g(2, 9, .88, 1.03), subtitle: g(2, 8, 2.00, .34), ordinal: field(g(0, 2, .95, .63), 'left', 'C52223', 28),
        bodyContent: g(2, 7, 2.56, 1.86), pointRegion: g(9, 3, 2.56, 2.28), count: 2 },
      comparison: { bodyContent: g(0, 9, band(2), .60), pointRegion: full(band(3), 1.65), order: 'columns', count: 2,
        marks: [rule(g(0, 6, band(3) - .16, .014), '151515'), rule(g(6, 6, band(3) - .16, .014), '151515')] },
      timeline: { bodyContent: full(band(2), .48), pointRegion: g(2, 9, band(3), 1.92), order: 'rows', count: 4,
        ordinal: field(g(0, 2, band(3), .58), 'left', 'C52223', 33),
        marks: [rule(place(g(2, 1, 0, 1).x - .09, band(3), .011, 1.82), '151515')] },
      process: { bodyContent: full(band(2), .60), pointRegion: full(band(3), 1.71), order: 'staggered', count: 3,
        marks: [rule(full(band(3) - .13, .014), '151515')] },
      chart: { 'plot-label': g(0, 9, 1.83, .31), chart: g(0, 9, 2.22, 2.58), metric: g(9, 3, 2.53, .66),
        metricLabel: g(9, 3, 3.33, 1.05), marks: [rule(place(g(9, 1, 0, 1).x - .08, 2.27, .01, 2.46), '545454')] },
      image: { hero: g(4, 8, 1.94, 2.79), credit: field(g(4, 8, 4.78, .22), 'right'),
        bodyContent: g(0, 4, 2.59, 1.26), count: 2, pointRegion: g(0, 4, 3.93, .97) },
      conclusion: { title: g(2, 10, 1.84, 1.1), subtitle: g(2, 10, 3.05, .38), bodyContent: g(2, 10, 4.25, .49),
        pointRegion: g(2, 9, 3.51, .66), count: 2, marks: [
          mark(place(0, 0, .30, H), 'C52223'), rule(g(2, 10, 3.0, .014), '151515'),
        ] },
    },
  };
});

const intelligence = packageFor({
  id: 'data-intelligence', name: 'Data Intelligence', version: 2, purpose: 'Quantitative readouts, operations and financial evidence.',
  palette: ['F4F8F7', '102A31', '007969', '4F6667', 'FFFFFF', 'A03E35'],
  type: [sans('IBM Plex Sans'), 'IBM Plex Sans', mono], scale: [39, 34, 26, 15, 11, 10], spacing: [.08, .16, .32, .56],
  grid: [12, .48, .39, .45, .18], budget: [65, 8, 6], chartStyle: ['CFDDDB', '007969', '4F6667'], tableStyle: ['BFCFCC', 'E8EFEE'],
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'Service monitor', agenda: 'Reporting sequence', section: 'Measures / outcomes', text: 'Interpretation',
    chart: 'Measured results', table: 'Source ledger', metric: 'Key measure', conclusion: 'Operating outlook' }),
  roles: {
    title: { title: full(.94, .91), subtitle: full(1.89, .43), metric: g(0, 4, 2.79, 1.0), metricLabel: g(4, 8, 2.90, .70),
      bodyContent: full(4.08, .63), pointRegion: null, marks: [rule(full(2.55, .02)), rule(full(3.99, .014), 'BFCFCC')] },
    section: { title: full(1.54, 1.4), subtitle: full(3.67, .41), bodyContent: full(4.17, .49),
      pointRegion: null, marks: [mark(place(0, 3.43, W, 1.47), 'DCEFEB')], overlaps: [['mark-1', 'subtitle'], ['mark-1', 'bodyContent']] },
    text: { title: full(.80, .82), subtitle: full(1.67, .28), bodyContent: g(0, 3, 2.00, 2.64), pointRegion: g(3, 9, 2.03, 2.62),
      count: 4, order: 'rows', marks: [rule(place(g(3, 1, 0, 1).x - .10, 2, .011, 2.66), 'BFCFCC')] },
    chart: { 'plot-label': g(0, 8, 1.82, .31), chart: g(0, 8, 2.18, 2.67),
      'ledger-label': g(8, 4, 1.83, .3), table: g(8, 4, 2.18, 2.67) },
    metric: { metric: g(0, 5, 2.38, 1.14), metricLabel: g(5, 7, 2.51, 1.03), bodyContent: full(4.03, .72),
      marks: [rule(full(2.19, .012)), rule(full(3.89, .012), 'BFCFCC')] },
    image: { title: full(.81, .86), subtitle: full(1.73, .34), hero: g(6, 6, 2.16, 2.40),
      credit: field(g(6, 6, 4.63, .23), 'right'), bodyContent: g(0, 6, 2.49, 1.0), pointRegion: g(0, 6, 3.59, 1.26), count: 2 },
    conclusion: { title: g(0, 8, 1.26, 1.16), subtitle: g(0, 6, 2.59, .56), bodyContent: g(0, 6, 3.35, 1.26),
      pointRegion: g(7, 5, 2.93, 1.75), count: 3, order: 'rows', marks: [
        rule(g(7, 5, 2.69, .019)), rule(g(7, 5, 4.76, .014), 'BFCFCC'),
      ] },
  },
}));

const cinematic = packageFor({
  id: 'cinematic', name: 'Cinematic', version: 2, purpose: 'Product reveals, keynotes and deliberate intertitles.',
  palette: ['10100F', 'F9EFE0', 'E9A15F', 'B8ADA0', '181613'], type: [sans('Space Grotesk'), 'Manrope'],
  scale: [56, 46, 30, 18, 12, 10], spacing: [.14, .28, .56, .84], grid: [6, .52, .46, .43, .24], budget: [30, 6, 5],
  chartStyle: ['544941', 'E9A15F', 'F9EFE0'], tableStyle: ['584B42', '24201B'], treatment: 'edge-cover', citation: 'right', lineSpacing: 1.14,
}, ({ g, full, rule }) => {
  const reveal = {
    eyebrow: field(full(.27, .24), 'center'), title: field(full(.58, 1.03), 'center'),
    subtitle: field(full(1.64, .35), 'center'), bodyContent: null, pointRegion: null,
    hero: place(0, 0, W, H), requireHero: true, bleed: true,
    credit: field(g(3, 3, 4.91, .22), 'right'),
    marks: [mark(place(0, 0, 10, 2.10), '10100F'), mark(place(0, 4.78, 10, .845), '10100F')],
    overlaps: [['hero', 'mark-1'], ['hero', 'mark-2'], ...['eyebrow', 'title', 'subtitle'].flatMap((slot) =>
      [['hero', slot], ['mark-1', slot]]), ...['credit', 'footer', 'diagnostic'].flatMap((slot) =>
      [['hero', slot], ['mark-2', slot]])],
  };
  return {
    labels: labels({ title: 'Opening scene', agenda: 'Program', section: 'Interlude', text: 'The reveal', chart: 'The proof',
      metric: 'One measure', image: 'A closer look', conclusion: 'Closing scene' }, 'Intertitle'),
    roles: {
      title: reveal, image: reveal,
      section: { title: field(full(2.13, 1.07), 'center'), eyebrow: field(full(1.62, .24), 'center'),
        subtitle: field(full(3.40, .46), 'center'), bodyContent: field(g(1, 4, 3.91, .77), 'center'), pointRegion: null,
        marks: [rule(place(4.63, 3.29, .74, .017))] },
      text: { title: field(g(1, 4, .95, 1.15), 'center'), eyebrow: field(full(.48, .22), 'center'),
        subtitle: field(g(1, 4, 2.13, .40), 'center'), bodyContent: field(g(1, 4, 2.62, 1.16), 'center'),
        pointRegion: g(1, 4, 3.88, 1.0), count: 2, marks: [rule(place(4.62, 2.54, .76, .016))] },
      metric: { title: field(full(.86, .82), 'center'), eyebrow: field(full(.48, .22), 'center'),
        subtitle: field(full(1.75, .34), 'center'), metric: field(full(2.24, 1.20), 'center', null, 72),
        metricLabel: field(full(3.59, .60), 'center'), bodyContent: field(full(4.33, .53), 'center'),
        marks: [rule(place(4.60, 4.22, .80, .02))] },
      chart: { title: g(1, 4, .89, .83), eyebrow: g(1, 4, .46, .24), subtitle: g(1, 4, 1.76, .30),
        'plot-label': g(1, 4, 2.11, .26), chart: g(1, 4, 2.44, 2.40) },
      conclusion: { title: g(0, 4, 1.22, 1.56), subtitle: g(0, 4, 2.95, .40),
        bodyContent: g(0, 4, 3.46, .46), pointRegion: g(0, 4, 4.02, .86), count: 2,
        hero: place(7.23, 1.33, 2.05, 3.15), credit: field(place(6.61, 4.79, 2.87, .21), 'right'), requireHero: true,
        marks: [rule(place(.52, .95, 1.0, .02)), mark(place(6.99, 1.10, 2.48, 3.59), '37271C')],
        overlaps: [['mark-2', 'hero']] },
    },
    reading: { title: field(full(1.59, 1.19), 'center'), eyebrow: field(full(.95, .23), 'center'),
      subtitle: field(full(2.95, .42), 'center'), bodyContent: g(0, 3, 3.52, 1.37),
      pointRegion: g(3, 3, 3.52, 1.37), count: 3, marks: [rule(place(4.61, 2.85, .78, .015))] },
  };
});

const waves = [[boardroom, swiss, intelligence, cinematic], narrativePackages, expressivePackages];
export const premiumWaves = Object.freeze(waves.map((wave) => Object.freeze(wave.map(({ theme }) => theme.id))));
const originalPackages = waves.flat();
const packages = [...originalPackages, ...originalPackages.map(refinePackage)];
export const premiumRegistry = createDesignRegistry({
  themes: packages.map(({ theme }) => theme),
  layouts: packages.flatMap(({ layouts }) => layouts),
});
