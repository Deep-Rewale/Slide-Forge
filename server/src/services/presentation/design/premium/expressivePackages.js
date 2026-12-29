import { field, labels, mark, place } from './layouts.js';
import { packageFor, sans, serif } from './packageFor.js';

const violet = 'CAA0F4';
const acid = 'D9F46A';
const coral = 'FF805C';
const pine = '141026';
const studio = packageFor({
  id: 'studio-pop', name: 'Studio Pop', purpose: 'Creative proposals, portfolio stories and design specimens.',
  palette: ['F9F2DE', pine, violet, '574964', 'FFFDF7'], type: [sans('Space Grotesk'), 'Inter'],
  scale: [54, 44, 31, 16, 12, 10], spacing: [.12, .24, .48, .72], grid: [8, .48, .44, .42, .22],
  budget: [65, 6, 5], chartStyle: ['DBD0C7', '694490', '51455D'], tableStyle: ['CCBFAE', 'EEE5D7'],
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'Studio study', agenda: 'The work', section: 'Work in progress', text: 'The case story',
    comparison: 'Two specimens', chart: 'Field results', image: 'Specimen board', conclusion: 'Portfolio / next' }),
  roles: {
    title: { eyebrow: g(0, 4, .53, .24), title: g(0, 4, 1.07, 2.70), subtitle: g(0, 4, 3.99, .73),
      bodyContent: null, pointRegion: null, hero: place(5.93, .88, 3.02, 3.24), requireHero: true,
      credit: field(place(5.58, 4.49, 3.85, .24), 'right'),
      marks: [mark(place(5.42, .42, 4.10, 4.47), violet), mark(place(5.71, .68, 3.44, 3.66), acid),
        mark(place(8.88, 4.10, .42, .42), coral, 'ellipse')],
      overlaps: [['mark-1', 'mark-2'], ['mark-1', 'hero'], ['mark-1', 'mark-3'], ['mark-1', 'credit'],
        ['mark-2', 'hero'], ['mark-2', 'mark-3']] },
    section: { background: acid, eyebrow: g(0, 5, .77, .25), title: g(0, 5, 1.63, 1.66),
      subtitle: g(0, 5, 3.54, .39), bodyContent: g(0, 5, 4.07, .52), pointRegion: null,
      marks: [mark(place(6.7, 0, 3.30, 5.625), violet), mark(place(6.45, 1.93, .50, .50), coral, 'ellipse')],
      overlaps: [['mark-1', 'mark-2']] },
    text: { title: g(0, 6, .88, 1.09), subtitle: g(0, 6, 2.06, .30),
      bodyContent: g(0, 5, 2.76, 1.65), pointRegion: g(5, 3, 2.76, 1.93), count: 2,
      marks: [mark(g(5, 3, 2.60, 2.28), violet)], overlaps: [['mark-1', 'point-1'], ['mark-1', 'point-2']] },
    chart: { title: g(3, 5, .88, 1.0), subtitle: g(3, 5, 1.95, .39),
      'plot-label': g(3, 5, 2.42, .42), chart: g(3, 5, 2.87, 2.00),
      metric: field(place(.68, 2.50, 2.40, .90), 'left', pine, 51),
      metricLabel: field(place(.72, 3.60, 2.20, .77), 'left', pine),
      marks: [mark(g(0, 3, 1.84, 3.03), violet)], overlaps: [['mark-1', 'metric-value'], ['mark-1', 'metric-label']] },
    image: { hero: g(2, 6, 1.87, 2.60), credit: field(g(2, 6, 4.57, .26), 'right'),
      bodyContent: g(0, 2, 2.11, 1.56), pointRegion: g(0, 2, 3.74, 1.16), count: 1,
      marks: [mark(place(g(2, 1, 0, 1).x - .13, 1.74, 6.90, 2.78), acid)], overlaps: [['mark-1', 'hero']] },
    conclusion: { background: violet, eyebrow: g(3, 5, .62, .27), title: g(3, 5, 1.46, 1.56),
      subtitle: g(3, 5, 3.08, .36), bodyContent: g(3, 5, 3.54, .43), pointRegion: g(3, 5, 4.03, .90), count: 2,
      hero: place(.71, 1.12, 2.69, 2.84), credit: g(0, 3, 4.47, .24), requireHero: true,
      marks: [mark(place(.49, .88, 3.10, 3.32), acid)], overlaps: [['mark-1', 'hero']] },
  },
}));

const atelier = packageFor({
  id: 'atelier', name: 'Atelier', purpose: 'Object-led luxury presentations, crafted products and hospitality.',
  palette: ['F5EEE4', '2E231E', '785337', '5F544D', 'FBF5ED'], type: [serif('Bodoni Moda'), 'Inter'],
  scale: [52, 43, 31, 16, 11, 10], spacing: [.13, .26, .52, .78], grid: [8, .69, .53, .43, .21],
  budget: [52, 5, 4], chartStyle: ['DAC8B9', '785337', '5F544D'], tableStyle: ['D4BEAD', 'F5EEE4'], citation: 'right',
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'The repair collection', agenda: 'Collection notes', section: 'Material and detail',
    text: 'A closer reading', metric: 'Care in practice', image: 'Object plate', chart: 'Field observations',
    table: 'Catalogue ledger', conclusion: 'An invitation' }),
  roles: {
    title: { eyebrow: g(0, 4, .70, .25), title: g(0, 5, 1.80, 1.86), subtitle: g(0, 4, 3.83, .63), bodyContent: null,
      pointRegion: null, hero: place(6.83, .70, 2.17, 3.88), requireHero: true, credit: field(g(5, 3, 4.81, .21), 'right'),
      marks: [mark(place(6.56, .48, 2.69, 4.27), 'E5D4C2'), rule(g(0, 3, 1.47, .010))], overlaps: [['mark-1', 'hero']] },
    section: { hero: place(.90, .83, 1.81, 3.41), credit: place(.80, 4.42, 3.23, .22), requireHero: true,
      eyebrow: g(3, 5, 1.46, .24), title: g(3, 5, 2.09, 1.34), subtitle: g(3, 5, 3.55, .40),
      bodyContent: g(3, 5, 4.03, .59), pointRegion: null,
      marks: [mark(place(.68, .63, 2.25, 3.80), 'E5D4C2'), rule(g(3, 5, 1.88, .009))], overlaps: [['mark-1', 'hero']] },
    text: { title: g(1, 7, .96, 1.13), eyebrow: g(1, 7, .53, .24), subtitle: g(1, 7, 2.20, .37),
      bodyContent: g(1, 6, 2.90, .87), pointRegion: g(1, 6, 3.88, 1.04), count: 2,
      marks: [rule(g(1, 6, 2.69, .009))] },
    metric: { metric: field(g(0, 4, 2.45, .99), 'left', '2E231E', 59),
      metricLabel: g(4, 4, 2.57, .91), marks: [rule(full(2.17, .011)), rule(full(3.81, .011))] },
    chart: { title: g(1, 7, .91, .79), eyebrow: g(1, 7, .53, .23), subtitle: g(1, 7, 1.81, .34),
      'plot-label': g(1, 6, 2.22, .31), chart: g(1, 6, 2.62, 2.24) },
    table: { title: g(1, 7, .91, .74), eyebrow: g(1, 7, .53, .23), subtitle: g(1, 7, 1.75, .32), table: g(1, 6, 2.26, 2.57) },
    image: { subtitle: g(0, 4, 1.61, .28), hero: place(5.91, 1.82, 3.04, 2.71), credit: field(place(5.79, 4.70, 3.16, .21), 'right'),
      bodyContent: g(0, 4, 2.34, 1.33), pointRegion: g(0, 4, 3.76, 1.13), count: 2,
      marks: [mark(place(5.69, 1.61, 3.49, 3.00), 'E5D4C2')], overlaps: [['mark-1', 'hero']] },
    conclusion: { title: g(0, 5, 2.00, 1.42), subtitle: g(0, 5, 3.49, .35), bodyContent: null,
      pointRegion: g(0, 5, 4.02, .94), count: 2, hero: place(7.08, .92, 1.80, 3.41),
      credit: field(place(6.12, 4.55, 3.18, .24), 'right'), requireHero: true,
      marks: [mark(place(6.87, .73, 2.20, 3.73), 'E5D4C2'), rule(g(0, 3, 1.76, .009))], overlaps: [['mark-1', 'hero']] },
  },
}));

const plum = '241C35';
const peach = 'F5D5BF';
const signal = packageFor({
  id: 'campaign-signal', name: 'Campaign Signal', purpose: 'Campaign launches, channel reports and next experiments.',
  palette: ['FFFAF5', plum, 'B94537', '65596E', 'FFFFFF'], type: [sans('Manrope'), 'IBM Plex Sans'],
  scale: [46, 36, 28, 16, 12, 10], spacing: [.11, .22, .44, .66], grid: [12, .53, .44, .44, .18],
  budget: [78, 6, 5], chartStyle: ['DDD3DC', '3556AA', 'B94537'], tableStyle: ['CCBACB', 'F7EDE9'],
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'The service campaign', agenda: 'Campaign brief', section: 'Message / channel / outcome', text: 'The creative decision',
    comparison: 'Campaign comparison', chart: 'Channel readout', table: 'Outcome and spend', timeline: 'Execution lanes',
    image: 'Creative exhibit', conclusion: 'Next experiment' }),
  roles: {
    title: { title: g(0, 8, 1.22, 1.65), eyebrow: g(0, 7, .55, .24),
      subtitle: g(0, 7, 3.58, .77), bodyContent: g(0, 7, 4.40, .46), pointRegion: null,
      hero: g(8, 4, .85, 3.39), credit: field(g(8, 4, 4.39, .24), 'right'), requireHero: true,
      marks: [mark(place(0, 3.42, 10, 1.52), peach), mark(place(6.55, .70, 3.08, 3.70), 'E1E8F7')],
      overlaps: [['mark-1', 'subtitle'], ['mark-1', 'bodyContent'], ['mark-1', 'mark-2'], ['mark-1', 'hero'],
        ['mark-1', 'credit'], ['mark-2', 'hero']] },
    section: { eyebrow: field(full(.45, .26), 'left', 'FFFFFF'), title: full(1.96, 1.18),
      subtitle: full(3.55, .48), bodyContent: full(4.10, .64), pointRegion: null,
      marks: [mark(place(0, 0, 10, 1.11), plum), rule(full(3.27, .02))], overlaps: [['mark-1', 'eyebrow']] },
    text: { title: g(0, 9, .88, .87), subtitle: g(0, 9, 1.85, .35), bodyContent: g(0, 8, 2.67, 1.58),
      pointRegion: g(8, 4, 2.69, 2.08), count: 2, marks: [rule(g(0, 8, 2.42, .014)), rule(g(8, 4, 2.42, .022), '3556AA')] },
    chart: { 'plot-label': g(0, 8, 1.82, .32), chart: g(0, 8, 2.24, 2.60),
      metric: field(g(9, 3, 2.56, .77), 'left', plum, 44), metricLabel: field(g(9, 3, 3.46, .98), 'left', plum),
      marks: [mark(g(8, 4, 2.31, 2.51), peach)], overlaps: [['mark-1', 'metric-value'], ['mark-1', 'metric-label']] },
    timeline: { bodyContent: full(1.91, .49), pointRegion: full(2.59, 2.16), count: 4, order: 'rows',
      marks: [rule(full(2.48, .025), '3556AA')] },
    image: { hero: g(0, 8, 1.89, 2.67), credit: g(0, 8, 4.65, .22), bodyContent: g(8, 4, 2.22, 1.11),
      pointRegion: g(8, 4, 3.48, 1.32), count: 2, marks: [rule(g(8, 4, 2.06, .025), '3556AA')] },
    conclusion: { title: full(1.25, 1.28), subtitle: full(2.73, .36), bodyContent: full(3.18, .46),
      pointRegion: full(4.05, .81), count: 2, order: 'columns', pointInk: 'FFFFFF',
      marks: [mark(place(0, 3.84, 10, 1.16), plum)],
      overlaps: [['mark-1', 'point-1'], ['mark-1', 'point-2'], ['mark-1', 'index-1'], ['mark-1', 'index-2']] },
  },
}));

export const expressivePackages = [studio, atelier, signal];
