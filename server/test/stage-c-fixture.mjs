export const pilotRows = [
  ['Week 1', '38', '20'], ['Week 2', '45', '25'], ['Week 3', '54', '35'], ['Week 4', '62', '50'],
];
const pilotHeader = ['Week', 'Repair rate (%)', 'Visits (count)'];
export const pilotCsv = [pilotHeader, ...pilotRows].map((row) => row.join(',')).join('\n');

export function makeStageCPlan({ fileId = '700000000000000000000001', citation } = {}) {
  const source = { fileId, fileName: 'pilot-log.csv', grid: 'Pilot log', kind: 'table' };
  const references = [citation ?? { fileId, refKey: 'pilot-record', label: 'Row 2', fileName: 'pilot-log.csv', format: 'csv', row: 2 }];
  const title = 'Making room for repair';
  function design(ordinal, theme, layout, more) {
    return { slideId: `6cb4fdbe-9419-4b22-8ab0-fcbb12a1b00${ordinal}`, policy: 'stage-c.1',
      theme: { id: theme, version: 1 }, layout: { id: layout, version: 1 }, ...more };
  }
  const cover = {
    type: 'title', title, subtitle: 'A four-week municipal service pilot', keyPoints: [], bodyContent: '',
    speakerNotes: 'Synthetic Stage B repair pilot, reproduced in the application pipeline.', sourceReferences: [],
  };
  const evidence = {
    type: 'chart', title: 'The repair rate reached 62%', subtitle: 'Share of visits resolved on the first visit',
    keyPoints: [], bodyContent: '', sourceReferences: references, speakerNotes: 'Rates and visit counts are synthetic.',
    chartData: { title: 'First-visit repair rate', categories: pilotRows.map(([week]) => week),
      series: [{ name: 'Repair rate', values: pilotRows.map(([, rate]) => Number(rate)) }], source },
    tableData: { header: [...pilotHeader], rows: pilotRows.map((row) => [...row]), source },
  };
  const slides = [
    { ...cover, design: design(1, 'cinematic', 'full-bleed-hero', {
      asset: { id: 'repair-lamp', version: 1, focal: { x: 0.64, y: 0.48 } }, continuity: 'portable-repair-lamp',
    }) },
    { ...evidence, design: design(2, 'data-intelligence', 'plot-ledger', {
      evidence: { period: 'Weeks 1–4', units: [{ series: 'Repair rate', unit: '%' }] },
    }) },
    { ...cover, design: design(3, 'cinematic', 'full-bleed-hero') },
    { ...evidence, title: 'Rate and visit count', subtitle: 'Same periods, different measures',
      chartData: { ...evidence.chartData, title: 'Pilot measures', series: [
        ...evidence.chartData.series, { name: 'Visits', values: pilotRows.map(([, , visits]) => Number(visits)) },
      ] },
      tableData: { header: ['Audit', 'Value'], rows: [
        ['Weeks in scope', String(pilotRows.length)],
        ['Total visits', String(pilotRows.reduce((sum, [, , count]) => sum + Number(count), 0))],
      ], source },
      speakerNotes: 'Synthetic pilot log. Total visits sum the four weekly counts.',
      design: design(4, 'data-intelligence', 'plot-ledger', {
        evidence: { period: 'Weeks 1–4', units: [{ series: 'Repair rate', unit: '%' }, { series: 'Visits', unit: 'count' }] },
      }) },
    { ...cover, type: 'conclusion', title: 'Expand the pilot', subtitle: '', keyPoints: ['Review two more sites.'] },
  ];
  return { title, estimatedSlideCount: slides.length, slides: slides.map((slide, index) => ({ ...slide, slideNumber: index + 1 })) };
}
