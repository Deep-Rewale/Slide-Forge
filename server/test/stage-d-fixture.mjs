import { randomUUID } from 'node:crypto';
import { PREMIUM_POLICY } from '../src/services/presentation/design/designRegistry.js';

export const premiumVersions = {
  boardroom: 1, 'swiss-grid': 1, 'data-intelligence': 2, cinematic: 2,
  venture: 1, dispatch: 1, 'research-folio': 1, 'obsidian-systems': 1,
  'studio-pop': 1, atelier: 1, 'campaign-signal': 1,
};
export const pilotHeader = ['Week', 'Repair rate (%)', 'Visits'];
export const pilotRows = [['W1', '38', '20'], ['W2', '45', '25'], ['W3', '54', '35'], ['W4', '62', '50']];
export const pilotCsv = [pilotHeader, ...pilotRows].map((row) => row.join(',')).join('\n');
export const pilotMetric = { value: 62, unit: '%', label: 'First-visit repairs', period: 'Week 4', basis: 'actual' };

export function makePremiumPlan(themeId, { fileId = '700000000000000000000001', citation, uuid = randomUUID } = {}) {
  const source = { fileId, fileName: 'pilot-log.csv', grid: 'Pilot log', kind: 'table' };
  const sources = [citation ?? { fileId, refKey: 'pilot-record', label: 'Rows 2–5', fileName: 'pilot-log.csv', format: 'csv', row: 2 }];
  const title = 'Making room for repair';
  const image = { id: themeId === 'swiss-grid' ? 'repair-lamp-mono' : 'repair-lamp', version: 1, focal: { x: .66, y: .48 } };
  const table = { header: [...pilotHeader], rows: pilotRows.map((row) => [...row]), source };
  const evidence = { period: 'Weeks 1–4', order: 'time', units: [{ series: 'Repair rate', unit: '%' }] };
  const chart = { title: 'First-visit repair rate', categories: pilotRows.map(([week]) => week),
    series: [{ name: 'Repair rate', values: pilotRows.map(([, rate]) => Number(rate)) }], source };
  const closingActions = ['Test two more sites.', 'Review next quarter.'];
  const coverAsset = ['cinematic', 'dispatch', 'studio-pop', 'atelier', 'campaign-signal'].includes(themeId);
  const sectionAsset = ['dispatch', 'atelier'].includes(themeId);
  const closeAsset = ['atelier', 'studio-pop', 'cinematic'].includes(themeId);
  const coversWithMetric = ['data-intelligence', 'venture'].includes(themeId);
  const plotsWithMetric = ['boardroom', 'swiss-grid', 'venture', 'dispatch', 'research-folio', 'studio-pop', 'campaign-signal', 'obsidian-systems'].includes(themeId);
  const copy = [
    ['title', title, 'A four-week municipal service pilot', {
      ...(coverAsset && { asset: image }),
      ...(coversWithMetric && { metric: pilotMetric }),
    }, coversWithMetric ? { sourceReferences: sources } : {}],
    ['agenda', 'What we’ll cover', 'The briefing in three parts', {}, {
      keyPoints: ['The service problem', 'What changed in the pilot', 'The next decision'],
    }],
    ['section', 'What changed', 'Weeks 1–4', sectionAsset ? { asset: image } : {}],
    ['executive-summary', 'Early signal, one decision', 'One pilot cohort', {}, {
      bodyContent: 'The first-visit repair rate reached 62% in Week 4.',
      keyPoints: ['Test two more sites.', 'Review results before expanding again.'], sourceReferences: sources,
    }],
    ['text', 'Service closer to home', 'A smaller operating footprint', {}, {
      bodyContent: 'The pilot put repair staff and basic tools closer to residents.',
      keyPoints: ['Take requests at the site.', 'Log outcomes after each visit.'],
    }],
    ['comparison', 'Week 1 and Week 4', 'Same measure and cohort', {}, {
      keyPoints: ['Week 1 · 38% across 20 visits', 'Week 4 · 62% across 50 visits'], sourceReferences: sources,
    }],
    ['metric', 'Repairs on the first visit', '', { metric: pilotMetric }, { sourceReferences: sources }],
    ['chart', 'The repair rate reached 62%', 'Share of visits resolved on the first visit', {
      evidence, ...(plotsWithMetric && { metric: pilotMetric }),
    }, {
      chartData: chart, ...(themeId === 'data-intelligence' && { tableData: table }), sourceReferences: sources,
    }],
    ['table', 'The pilot in numbers', 'Weekly service records', {}, { tableData: table, sourceReferences: sources }],
    ['timeline', 'Four weeks in the field', 'Pilot schedule', {}, {
      keyPoints: ['W1 · Open the pilot', 'W2 · Check site access', 'W3 · Check repair logs', 'W4 · Review results'],
    }],
    ['process', 'From request to repair', 'Three operational steps', {}, {
      keyPoints: ['Receive requests', 'Assign site visits', 'Log the outcome'],
    }],
    ['quote', 'The service principle', 'Pilot brief · illustrative quotation', {}, {
      bodyContent: 'The first visit should solve the problem when it can.',
    }],
    ['image', 'Portable repair lamp', 'Original fixture illustration', themeId ? { asset: image } : {}],
    ['conclusion', 'Expand the pilot', 'Decision requested', closeAsset ? { asset: image } : {}, { keyPoints: closingActions }],
    ['appendix', 'Pilot log and scope', 'Four weeks; one cohort', {}, {
      tableData: table, bodyContent: 'The rates are first-visit repairs; visits are counts.', sourceReferences: sources,
    }],
  ];
  const slides = copy.map(([type, heading, subtitle, pinned, content], index) => ({
    type, title: heading, subtitle, slideNumber: index + 1, bodyContent: '', keyPoints: [], sourceReferences: [],
    speakerNotes: 'Synthetic SlideForge Stage D municipal repair pilot. Figures are for visual verification.',
    ...content,
    ...(themeId && { design: { slideId: uuid(), policy: PREMIUM_POLICY,
      theme: { id: themeId, version: premiumVersions[themeId] },
      layout: { id: `${themeId}-${type}`, version: 1 }, ...pinned } }),
  }));
  return { title, estimatedSlideCount: slides.length, slides };
}

export function fallbackPlan() {
  const plan = makePremiumPlan('cinematic');
  const [cover, chart, narrative] = [plan.slides[0], plan.slides[7], plan.slides[4]];
  delete cover.design.asset;
  chart.design.evidence.units.push({ series: 'Visits', unit: 'count' });
  chart.chartData.series.push({ name: 'Visits', values: pilotRows.map((row) => Number(row[2])) });
  narrative.title = '日本語の発表資料：修理サービス';
  narrative.bodyContent = 'The first visit should resolve the problem when it can. '.repeat(34).trim();
  const greek = { ...plan.slides[2], title: 'مكان لإصلاح الأشياء', slideNumber: 4 };
  return { ...plan, title: 'Premium fallback proof', estimatedSlideCount: 4,
    slides: [cover, chart, narrative, greek].map((slide, index) => ({ ...slide, slideNumber: index + 1 })) };
}
