import { field, labels, mark, place } from './layouts.js';
import { mono, packageFor, sans, serif } from './packageFor.js';

const cobalt = '2446C2';
const lime = 'DDF785';
const navy = '17214B';
const venture = packageFor({
  id: 'venture', name: 'Venture', purpose: 'Investor presentations, product pitches and explicit asks.',
  palette: ['F6F9FF', navy, cobalt, '51617C', 'FFFFFF'],
  type: [sans('Manrope'), 'Inter'], scale: [49, 40, 30, 17, 12, 10], spacing: [.12, .24, .48, .72],
  grid: [10, .48, .42, .42, .20], budget: [55, 6, 5], chartStyle: ['C6D0E3', cobalt, '51617C'], tableStyle: ['BDC8E1', 'E9EFFA'],
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'The thesis', agenda: 'The pitch', section: 'The pivot', 'executive-summary': 'Why change',
    chart: 'Traction', metric: 'The proof point', image: 'Product close-up', conclusion: 'The ask' }),
  roles: {
    title: { eyebrow: g(0, 6, .42, .25), title: g(0, 6, 1.32, 1.73), subtitle: g(0, 5, 3.23, .85), bodyContent: g(0, 5, 4.19, .52),
      pointRegion: null, metric: field(place(6.56, 1.80, 2.93, 0.88), 'center', navy, 57),
      metricLabel: field(place(6.81, 2.86, 2.44, .69), 'center', navy),
      marks: [mark(place(6.03, 0, 3.97, 4.99), cobalt), mark(place(6.29, .82, 3.51, 3.51), lime, 'ellipse')],
      overlaps: [['mark-1', 'mark-2'], ['mark-1', 'metric-value'], ['mark-1', 'metric-label'],
        ['mark-2', 'metric-value'], ['mark-2', 'metric-label']] },
    section: { background: lime, ink: navy, title: g(0, 7, 2.00, 1.25), eyebrow: g(0, 7, 1.28, .25),
      subtitle: g(7, 3, 2.60, .56), bodyContent: g(0, 7, 3.57, .65), pointRegion: null,
      marks: [rule(place(g(7, 1, 0, 1).x - .12, 1.71, .014, 2.72), navy)] },
    text: { title: g(0, 8, 1.03, .89), subtitle: g(0, 8, 1.99, .34),
      bodyContent: g(0, 5, 2.90, 1.40), pointRegion: g(6, 4, 2.86, 1.91), count: 2,
      marks: [rule(g(0, 4, 2.68, .026)), rule(g(6, 4, 2.68, .026))] },
    chart: { 'plot-label': g(4, 6, 1.91, .44), chart: g(4, 6, 2.43, 2.36),
      metric: g(0, 4, 2.29, 1.08), metricLabel: g(0, 4, 3.52, .79),
      marks: [rule(place(g(4, 1, 0, 1).x - .12, 2.41, .014, 2.35), '50607B')] },
    image: { hero: g(4, 6, 1.83, 2.79), credit: field(g(4, 6, 4.70, .22), 'right'),
      bodyContent: g(0, 4, 2.82, 1.28), pointRegion: g(0, 4, 4.15, .72), count: 1 },
    conclusion: { background: cobalt, ink: 'FFFFFF', secondary: 'EFF3FF', signal: lime,
      title: full(1.20, 1.32), subtitle: full(2.64, .36), bodyContent: full(3.10, .43),
      pointRegion: full(3.69, 1.14), count: 2, order: 'columns', marks: [rule(full(3.53, .019), lime)] },
  },
}));

const dispatch = packageFor({
  id: 'dispatch', name: 'Dispatch', purpose: 'Editorial case studies, policy narratives and feature reporting.',
  palette: ['F9F5EB', '242220', '943C29', '5E5B56', 'FFFFFF'], type: [serif('Source Serif 4'), 'Inter'],
  scale: [48, 38, 29, 16, 11, 10], spacing: [.11, .22, .44, .66], grid: [12, .55, .50, .41, .18],
  budget: [85, 7, 5], chartStyle: ['DAD1C4', '5E5B56', '943C29'], tableStyle: ['CDC0AC', 'F4EEE2'], citation: 'right',
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'Dispatch / field edition', agenda: 'In this edition', section: 'Chapter lead', text: 'The feature',
    chart: 'Figure / field study', quote: 'In their words', image: 'From the field', conclusion: 'The last word' }),
  roles: {
    title: { title: g(0, 7, 1.21, 1.83), subtitle: g(0, 6, 3.17, .58), bodyContent: g(0, 6, 3.89, .80),
      pointRegion: null, hero: g(7, 5, 1.85, 2.55), requireHero: true, credit: field(g(7, 5, 4.50, .22), 'right'),
      marks: [rule(full(.91, .012), '8C7F70')] },
    section: { hero: g(0, 5, .70, 3.62), requireHero: true, credit: g(0, 5, 4.39, .22),
      eyebrow: g(5, 7, 1.64, .23), title: g(5, 7, 2.05, 1.19), subtitle: g(5, 7, 3.51, .44),
      bodyContent: g(5, 7, 4.07, .59), pointRegion: null, marks: [rule(g(5, 7, 3.39, .015), '8C7F70')] },
    text: { title: g(0, 11, .95, .71), subtitle: g(0, 7, 1.84, .33),
      bodyContent: g(0, 7, 2.50, 2.02), pointRegion: g(8, 4, 2.56, 1.92), count: 2,
      marks: [rule(g(0, 7, 2.32, .011), 'C6B7A7'), rule(g(8, 4, 2.32, .03))] },
    chart: { title: g(0, 5, 1.00, 1.18), subtitle: g(0, 5, 2.23, .63),
      metric: g(0, 5, 3.02, .81), metricLabel: g(0, 5, 3.95, .70),
      'plot-label': g(5, 7, 1.47, .46), chart: g(5, 7, 2.00, 2.73),
      marks: [rule(g(5, 7, 4.82, .012), '8C7F70')] },
    quote: { title: full(.87, .78), subtitle: g(2, 9, 4.02, .48), bodyContent: g(2, 9, 2.13, 1.62),
      marks: [rule(place(.86, 2.14, .028, 1.55))] },
    image: { hero: g(0, 7, 1.84, 2.83), credit: g(0, 7, 4.73, .22),
      bodyContent: g(7, 5, 2.33, 1.4), pointRegion: g(7, 5, 3.79, 1.09), count: 2 },
    conclusion: { title: full(1.67, 1.2), subtitle: full(3.14, .37), bodyContent: full(4.36, .51),
      pointRegion: g(0, 10, 3.62, .66), count: 2, marks: [rule(full(3.00, .013))] },
  },
}));

const research = packageFor({
  id: 'research-folio', name: 'Research Folio', purpose: 'Research questions, methods, evidence and limitations.',
  palette: ['FFFDF7', '222C34', '2D5B80', '526575', 'FFFFFF'], type: [serif('Source Serif 4'), 'Noto Sans'],
  scale: [42, 34, 27, 16, 12, 10], spacing: [.10, .20, .40, .60], grid: [12, .55, .44, .46, .20],
  budget: [95, 8, 5], chartStyle: ['CCD7DF', '2D5B80', '526575'], tableStyle: ['B8C9D5', 'E8EFF4'],
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'Research folio / study brief', agenda: 'Study structure', section: 'Findings',
    'executive-summary': 'Observed results', comparison: 'Matched observations', text: 'Method and context',
    chart: 'Figure / observed outcomes', table: 'Study observations', image: 'Field exhibit', conclusion: 'Findings and next study' }),
  roles: {
    title: { title: g(0, 8, 1.37, 1.98), subtitle: g(8, 4, 2.14, .90), bodyContent: g(0, 7, 4.07, .78),
      pointRegion: null, marks: [rule(full(.89, .014), '637D91'), mark(g(8, 4, 1.71, 1.70), 'E8EFF4')],
      overlaps: [['mark-2', 'subtitle']] },
    section: { eyebrow: g(4, 8, 1.47, .25), title: g(4, 8, 2.22, 1.00),
      subtitle: g(4, 8, 3.57, .40), bodyContent: g(4, 8, 4.08, .66), pointRegion: null,
      ordinal: field(g(0, 4, 2.12, 1.26), 'center', '2D5B80', 64),
      marks: [mark(place(0, 0, 3.23, 4.93), 'E8EFF4')], overlaps: [['mark-1', 'ordinal']] },
    text: { title: g(0, 9, .83, .85), subtitle: g(0, 9, 1.79, .35), bodyContent: g(0, 8, 2.68, 1.62),
      pointRegion: g(8, 4, 2.69, 1.86), count: 2,
      marks: [rule(g(0, 8, 2.40, .014)), rule(g(8, 4, 2.40, .014))] },
    chart: { 'plot-label': g(0, 8, 1.82, .32), chart: g(0, 8, 2.23, 2.59),
      metric: field(g(8, 4, 2.56, .85), 'left', '2D5B80', 40), metricLabel: g(8, 4, 3.65, .73),
      marks: [rule(place(g(8, 1, 0, 1).x - .10, 2.28, .013, 2.49), '748596')] },
    image: { hero: g(3, 9, 1.86, 2.74), credit: field(g(3, 9, 4.68, .22), 'right'),
      bodyContent: g(0, 3, 2.08, 1.26), pointRegion: g(0, 3, 3.48, 1.3), count: 2 },
    conclusion: { title: full(1.20, 1.03), subtitle: full(2.37, .35), bodyContent: full(2.96, .47),
      pointRegion: full(3.56, 1.27), count: 3, order: 'columns', marks: [rule(full(2.86, .014))] },
  },
}));

const obsidian = packageFor({
  id: 'obsidian-systems', name: 'Obsidian Systems', purpose: 'Technical capabilities, architecture and implementation.',
  palette: ['101522', 'EEF4FA', '7DE3C7', 'AAB6CD', '171F31'], type: [sans('Space Grotesk'), 'IBM Plex Sans', mono],
  scale: [44, 36, 27, 16, 12, 10], spacing: [.09, .18, .36, .54], grid: [12, .50, .42, .42, .16],
  budget: [70, 7, 6], chartStyle: ['34445D', '7DE3C7', 'AAB6CD'], tableStyle: ['50617B', '26354B'],
}, ({ g, full, rule }) => ({
  labels: labels({ title: 'System brief', agenda: 'Capability index', section: 'System layer', text: 'Capability detail',
    chart: 'Core telemetry', table: 'Specification matrix', image: 'System exhibit', conclusion: 'Next gate' }),
  roles: {
    title: { title: g(0, 7, 1.34, 1.82), subtitle: g(0, 7, 3.26, .60),
      bodyContent: g(8, 4, 2.13, 1.01), pointRegion: g(8, 4, 3.25, 1.36), count: 2,
      marks: [
        mark(g(7, 5, 1.08, 3.70), '26354B'),
        rule(g(8, 4, 1.48, .016)), rule(g(8, 4, 2.00, .012), '536580'),
        rule(g(8, 4, 3.18, .012), '536580'), rule(g(8, 4, 4.63, .012), '536580'),
      ], overlaps: [['mark-1', 'mark-2'], ['mark-1', 'mark-3'], ['mark-1', 'mark-4'], ['mark-1', 'mark-5'],
        ['mark-1', 'bodyContent'], ['mark-1', 'point-1'], ['mark-1', 'point-2']] },
    section: { eyebrow: g(1, 10, 1.36, .24), title: g(1, 10, 1.99, 1.11),
      subtitle: g(1, 10, 3.40, .48), bodyContent: g(1, 10, 4.00, .52), pointRegion: null,
      marks: [
        rule(full(.99, .012), '596A86'), rule(full(4.72, .012), '596A86'),
        rule(place(.51, 1.00, .013, 3.72), '596A86'), rule(place(9.49, 1.00, .013, 3.72), '596A86'),
        rule(g(1, 10, 3.22, .013)),
      ] },
    text: { bodyContent: g(0, 7, 2.42, 2.27), pointRegion: g(8, 4, 2.42, 2.24), count: 2,
      marks: [rule(g(0, 7, 2.18, .013)), rule(g(8, 4, 2.18, .013), '596A86')] },
    chart: { 'plot-label': g(4, 8, 1.88, .42), chart: g(4, 8, 2.34, 2.51),
      metric: g(0, 4, 2.39, .89), metricLabel: g(0, 4, 3.48, .71),
      marks: [rule(place(g(4, 1, 0, 1).x - .09, 2.34, .012, 2.46), '536580')] },
    image: { hero: g(3, 9, 1.85, 2.68), credit: field(g(3, 9, 4.60, .22), 'right'),
      bodyContent: g(0, 3, 2.10, 1.23), pointRegion: g(0, 3, 3.43, 1.26), count: 2 },
    conclusion: { title: g(0, 6, 1.34, 1.49), subtitle: g(0, 6, 2.97, .37), bodyContent: g(0, 6, 3.47, .77),
      pointRegion: g(7, 5, 2.12, 2.23), count: 2, order: 'rows',
      marks: [rule(g(7, 5, 1.83, .025)), rule(g(7, 5, 4.63, .014), '596A86')] },
  },
}));

export const narrativePackages = [venture, dispatch, research, obsidian];
