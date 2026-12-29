import { fallbackPlan, makePremiumPlan, premiumVersions, pilotCsv, pilotHeader, pilotRows, pilotMetric } from './stage-d-fixture.mjs';

const genres = {
  boardroom: ['Portfolio strategy', 'Capital allocation · committee brief', 'Approve the next site', 'Shift capacity east',
    'Reconcile the portfolio', 'Approve the staged plan', 'Strategy', 'strategy', 'utilization', '%', [61, 67, 71, 78],
    'Move maintenance capacity closer to the two busiest depots.', ['Release one crew in July.', 'Review the queue in September.']],
  'swiss-grid': ['A brief on order', 'An editorial systems study', 'The modular field', 'Order without symmetry',
    'Read the index', 'Lock the baseline', 'Grid study', 'module', 'Aligned blocks', 'count', [12, 17, 19, 24],
    'Each draft was checked against the same twelve-column grid.', ['Align captions to the sixth band.', 'Keep the fourth column open.']],
  'data-intelligence': ['A margin for error', 'Operating margin · financial analysis', 'The operating window', 'Separate the drivers',
    'Audit the source ledger', 'Test the cost outlook', 'Margin', 'material-study', 'Operating margin', '%', [13, 15, 17, 18],
    'Operating margin is measured on the same basis in all four periods.', ['Recheck materials costs.', 'Validate the scenario next quarter.']],
  cinematic: ['Meet Halo', 'A new light for the desk', 'After dark', 'Make room for focus',
    'A closer look at Halo', 'See Halo in the studio', 'Launch', 'halo', 'Run time', 'hours', [6, 7, 8, 9],
    'A soft ring moves the light away from the source.', ['See a hands-on demo.', 'Review the test conditions.']],
  venture: ['Capacity on demand', 'Relay · synthetic seed brief', 'The bottleneck', 'Make every shift count',
    'A device for the field', 'Fund the next deployment', 'Seed', 'strategy', 'Active sites', 'count', [3, 5, 8, 12],
    'Relay helps depots share maintenance capacity without adding a second dispatch desk.', ['Open a second region.', 'Hire two field operators.']],
  dispatch: ['The Salt Yard', 'A story about a changing shoreline', 'The second tide', 'Where the quay ends',
    'An evening on the quay', 'The waterfront stays open', 'Field edition', 'salt-yard', 'Open days', 'days', [8, 12, 19, 23],
    'At the old loading edge, a stepped public court replaced the sealed retaining wall.', ['Follow up with the maintenance crew.', 'Return after winter.']],
  'research-folio': ['Under the canopy', 'A synthetic field methods study', 'The sampling method', 'Separate observation from inference',
    'Sampling field plate', 'Repeat under shade', 'Canopy', 'canopy', 'Observed plots', 'count', [14, 17, 20, 24],
    'The four rounds used the same transects; the exhibit is illustrative and encodes no observations.', ['Revisit in the dry season.', 'Report site-level variation.']],
  'obsidian-systems': ['The relay boundary', 'Event delivery · architecture brief', 'Intake and dispatch', 'Isolate the worker',
    'The event path', 'Hold at the replay gate', 'Architecture', 'event-path', 'Delivered events', 'count', [31, 43, 47, 63],
    'Ingress appends to the queue. The worker consumes queued events and records a result.', ['Verify idempotent replay.', 'Measure queue depth under load.']],
  'studio-pop': ['Objects in play', 'Studio edition · print and identity', 'Print in motion', 'Build a graphic rhythm',
    'The print specimen', 'Make the next edition', 'Portfolio', 'pop-specimen', 'Print variations', 'count', [3, 5, 7, 9],
    'A single offset disc connects the print study to a bolder poster format.', ['Test the poster at distance.', 'Proof the violet ink.']],
  atelier: ['Terra', 'Objects in fired clay · collection 01', 'Clay and light', 'The weight of a line',
    'Fluted vessel', 'An invitation to Terra', 'Collection', 'terra', 'Fired pieces', 'count', [5, 6, 8, 10],
    'The fluted body is finished by hand before firing in small batches.', ['View the collection.', 'Book a studio visit.']],
  'campaign-signal': ['Get out early', 'Daybreak · synthetic launch campaign', 'The first signal', 'Turn interest into action',
    'The campaign artwork', 'Run the next creative test', 'Daybreak', 'daybreak', 'Completed signups', 'count', [19, 26, 33, 41],
    'A single visual cue connects the landing page and the commuter poster.', ['Test the morning placement.', 'Review signups next Friday.']],
};

export const commonSource = { name: 'pilot-log.csv', grid: 'Pilot log', header: pilotHeader, rows: pilotRows, csv: pilotCsv };

export function refinementFallbacks({ fileId, citation }) {
  const plan = fallbackPlan();
  for (const slide of plan.slides) {
    slide.design.theme.version += 1;
    slide.design.layout.version = 2;
    if (slide.chartData?.source) slide.chartData.source.fileId = fileId;
    if (slide.sourceReferences.length) slide.sourceReferences = [citation];
  }
  return plan;
}

export function genreSource(theme) {
  const [, , , , , , grid, , measure, unit, values] = genres[theme];
  const header = ['Period', `${measure} (${unit})`];
  const rows = values.map((value, index) => [`P${index + 1}`, String(value)]);
  return { name: `${theme}-synthetic.csv`, grid, header, rows, csv: [header, ...rows].map((row) => row.join(',')).join('\n') };
}

export function refinementPlan(theme, options = {}, genre = false) {
  const plan = makePremiumPlan(theme, options);
  const file = genre ? genreSource(theme) : commonSource;
  for (const { design } of plan.slides) {
    design.theme.version = premiumVersions[theme] + 1;
    design.layout.version = 2;
  }
  if (options.portable) for (const { design } of plan.slides) design.fontProfile = 'portable';
  if (!genre) {
    const [, , , , , , , chart, , , , , image] = plan.slides;
    if (theme === 'research-folio') plan.slides[0].design.asset = image.design.asset;
    if (theme === 'atelier') chart.design.metric = pilotMetric;
    return plan;
  }

  const [title, subtitle, section, narrative, imageTitle, close, , asset, measure, unit, values, description, actions] = genres[theme];
  const fileId = options.fileId ?? '700000000000000000000001';
  const source = { fileId, fileName: file.name, grid: file.grid, kind: 'table' };
  const refs = [options.citation ?? { fileId, fileName: file.name, refKey: 'synthetic', label: 'Rows 2–5', format: 'csv', row: 2 }];
  const metric = { value: values.at(-1), unit, label: measure, period: 'Period 4', basis: 'actual' };
  const evidence = { period: 'Periods 1–4', order: 'time', units: [{ series: measure, unit }] };
  const tableData = { header: file.header, rows: file.rows, source };
  const chartData = { title: measure, categories: file.rows.map(([period]) => period), series: [{ name: measure, values }], source };
  const visual = { id: asset, version: 1, focal: { x: theme === 'atelier' ? .60 : theme === 'cinematic' ? .60 : .50, y: .55 } };
  const result = `${values.at(-1)}${unit === '%' ? '%' : ''}`;
  const [cover, agenda, divider, summary, article, comparison, keyMetric, chart, table, timeline, process, quote, image, closing, appendix] = plan.slides;
  const edits = [
    [cover, { title, subtitle }],
    [agenda, { title: 'In this edition', subtitle: '', keyPoints: [section, narrative, close] }],
    [divider, { title: section, subtitle: 'The second part of the brief' }],
    [summary, { title: narrative, subtitle: 'One observed outcome', bodyContent: `${measure}: ${result} in Period 4.`, keyPoints: actions, sourceReferences: refs }],
    [article, { title: narrative, subtitle: '', bodyContent: description, keyPoints: actions }],
    [comparison, { title: 'Opening and latest period', subtitle: `${measure} (${unit})`, keyPoints: [`P1 · ${values[0]}`, `P4 · ${values.at(-1)}`], sourceReferences: refs }],
    [keyMetric, { title: measure, subtitle: '', sourceReferences: refs }],
    [chart, { title: `${measure} by period`, subtitle: 'Four synthetic observations', chartData, sourceReferences: refs }],
    [table, { title: 'The source records', subtitle: 'One measure across four periods', tableData, sourceReferences: refs }],
    [timeline, { title: 'The review sequence', subtitle: '', keyPoints: ['Set the baseline.', 'Check intake.', 'Check the record.', 'Review the latest period.'] }],
    [process, { title: theme === 'obsidian-systems' ? 'The event path' : 'Prepare the next review', subtitle: '',
      keyPoints: theme === 'obsidian-systems' ? ['Ingress accepts the event.', 'Queue records it.', 'Worker consumes it.'] : ['Confirm scope.', 'Review the source.', 'Report the result.'] }],
    [quote, { title: 'The working principle', subtitle: 'Synthetic briefing statement', bodyContent: description }],
    [image, { title: imageTitle, subtitle: 'Original illustrative exhibit' }],
    [closing, { title: close, subtitle: 'Next action', keyPoints: actions }],
    [appendix, { title: 'Source and scope', subtitle: 'Synthetic data for design review', bodyContent: 'Treat these values as illustrative only.', tableData, sourceReferences: refs }],
  ];
  for (const [slide, values] of edits) {
    Object.assign(slide, values);
    slide.speakerNotes = 'Synthetic SlideForge genre review. No claims about a real organization, object, or measured population.';
    if (slide.design.asset) slide.design.asset = visual;
    if (slide.design.metric) slide.design.metric = metric;
  }
  chart.design.evidence = evidence;
  if (chart.tableData) chart.tableData = tableData;
  if (theme === 'atelier') chart.design.metric = metric;
  if (theme === 'research-folio') cover.design.asset = visual;
  if (theme === 'venture') {
    closing.design.metric = { value: 750000, unit: 'USD', label: 'Proposed seed raise', basis: 'target' };
    closing.speakerNotes += ' The proposed $750,000 seed raise is an explicit fictional planning assumption, separate from the site-count dataset.';
  }
  return { ...plan, title: `${title} — synthetic ${file.grid.toLowerCase()} brief` };
}
