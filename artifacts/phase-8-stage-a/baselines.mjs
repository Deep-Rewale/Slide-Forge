// Audit-only runner. It creates a fresh local account/project and writes review
// artifacts; it does not change the app, provider configuration, or renderer.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { allTypesPlan } from '../../server/test/phase4-fixtures.mjs';
import { refKey } from '../../server/src/services/ai/citations.js';

const serverRequire = createRequire(new URL('../../server/package.json', import.meta.url));
const clientRequire = createRequire(new URL('../../client/package.json', import.meta.url));
const { chromium } = clientRequire('playwright');
const { PDFDocument, StandardFonts } = serverRequire('pdf-lib');
const ExcelJS = serverRequire('exceljs');
const { Document, Paragraph, Packer } = serverRequire('docx');
const JSZip = serverRequire('jszip');
const baseURL = process.env.SLIDEFORGE_AUDIT_PREVIEW || 'http://127.0.0.1:4184';
const output = process.env.SLIDEFORGE_AUDIT_OUTPUT;
const root = output ? pathToFileURL(resolve(output) + sep) : new URL('./', import.meta.url);
assert.equal(new URL(baseURL).hostname, '127.0.0.1', 'Use a local preview.');

const scenarios = [
  {
    id: '01-corporate', title: 'Northwind Service Group — Q3 operating review', theme: 'professional', slides: 8,
    audience: 'Operating committee', objective: 'Explain regional performance and decide where to prioritize service capacity.',
    prose: [
      'Northwind Service Group ended Q3 with $18.4M in recognized revenue, up from $17.1M in Q2.',
      'The Northeast recovered after opening a second consolidation window; on-time delivery reached 97.8%.',
      'The Southwest has the most urgent capacity risk. Two overtime shifts were needed each week in September.',
      'Approve a four-week load-balancing trial before committing to an additional permanent depot.',
    ],
    grid: [['Region', 'Q2 revenue USD M', 'Q3 revenue USD M', 'Q3 margin %'],
      ['Northeast', 5.6, 6.1, 22], ['Central', 4.8, 5, 19], ['Southwest', 3.9, 4.4, 15], ['Pacific', 2.8, 2.9, 21]],
  },
  {
    id: '02-startup-pitch', title: 'RouteKit — seed financing brief', theme: 'dark', slides: 8,
    audience: 'Seed investors', objective: 'Describe the field-routing problem, the pilot evidence, and the next funding milestone.',
    prose: [
      'Independent maintenance operators lose billable time to rescheduling, duplicate site visits, and hand-entered job notes.',
      'RouteKit combines a dispatch timeline with a mobile proof-of-work record for teams that do not have enterprise routing software.',
      'A 12-week pilot covered 840 visits. Same-day rescheduling fell from 21% to 13% across the participating teams.',
      'The team seeks $1.8M for 18 months of runway to validate subscriptions and expand from 3 pilot teams to 12.',
    ],
    grid: [['Pilot stage', 'Active teams', 'Jobs logged', 'Reschedule %'],
      ['Baseline', 3, 208, 21], ['Week 4', 3, 249, 17], ['Week 8', 3, 383, 13]],
  },
  {
    id: '03-financial-analysis', title: 'Veridian Components — margin and working capital', theme: 'minimal', slides: 9,
    audience: 'Finance leadership', objective: 'Explain margin compression and the working-capital opportunity without mixing measures.',
    prose: [
      'Revenue rose to $23.1M in Q4, but gross margin declined to 28.6% as expedited freight raised cost of sales.',
      'Inventory days fell from 61 to 54 in the second half after changes to reorder points.',
      'Receivables remain the largest working-capital priority; review the overdue distributor balances before setting a cash target.',
    ],
    extension: 'xlsx',
    grid: [['Quarter', 'Revenue USD M', 'Gross profit USD M', 'Gross margin %', 'Inventory days', 'Receivable days'],
      ['Q1', 18.4, 5.8, 31.5, 63, 46], ['Q2', 19.7, 6.1, 31, 61, 47],
      ['Q3', 21.8, 6.4, 29.4, 57, 51], ['Q4', 23.1, 6.6, 28.6, 54, 55]],
  },
  {
    id: '04-education', title: 'Why city blocks heat up', theme: 'minimal', slides: 7,
    audience: 'Secondary-school science students', objective: 'Explain surface temperature using a neighborhood experiment.',
    extension: 'pdf',
    prose: [
      'Urban heat is shaped by surface materials, shade, airflow, and the amount of water available for evaporation.',
      'The class measured four nearby surfaces at noon with the same infrared thermometer to keep the comparison fair.',
      'Dark asphalt reached 51 degrees C while the shaded pavement reached 32 degrees C. These are surface readings, not air temperatures.',
      'Ask students to predict how rain, clouds, or a different time of day would change the experiment.',
    ],
    grid: [['Surface', 'Noon surface temp C', '15:00 surface temp C'],
      ['Dark asphalt', 51, 54], ['Light concrete', 42, 45], ['Grass', 35, 36], ['Shaded pavement', 32, 34]],
  },
  {
    id: '05-research', title: 'Shift timing and sleep — pilot results', theme: 'professional', slides: 8,
    audience: 'Research methods seminar', objective: 'Present the study design, descriptive results, and limits on causal inference.',
    extension: 'docx',
    prose: [
      'This observational pilot followed 48 volunteers across early, late, and rotating work schedules over four weeks.',
      'Participants recorded nightly sleep duration and time awake in a diary. Group assignment was not randomized.',
      'Rotating-shift participants averaged 6.3 hours of recorded sleep; differences may reflect workload, household schedule, or reporting bias.',
      'Use the pilot to estimate recruitment and missingness for a larger study, not to make a causal or clinical claim.',
    ],
    grid: [['Schedule', 'Participants', 'Mean hours asleep', 'Diary completion %'],
      ['Early', 16, 7.1, 94], ['Late', 16, 6.8, 91], ['Rotating', 16, 6.3, 86]],
  },
  {
    id: '06-product-overview', title: 'Atlas Field Hub — product walkthrough', theme: 'dark', slides: 7,
    audience: 'Operations buyers', objective: 'Show the dispatch-to-handoff workflow and the product’s intended users.',
    image: true,
    prose: [
      'Atlas Field Hub gives dispatchers and field managers one queue for open, in-progress, and completed service visits.',
      'A dispatcher assigns an owner and time window. The technician records a checklist and a handoff note.',
      'Field managers can read the shift board without opening each job. Customers receive only the approved handoff summary.',
      'The supplied shift-board mock illustrates status categories; it does not show live customer records.',
    ],
  },
  {
    id: '07-marketing', title: 'Harbor Week — campaign readout', theme: 'dark', slides: 8,
    audience: 'Growth and brand team', objective: 'Compare acquisition channels and explain which message to test next.',
    prose: [
      'Harbor Week promoted free neighborhood repair clinics with a simple message: fix one thing before replacing it.',
      'Email drove 420 registrations on 12,400 impressions; paid social generated reach but a lower registration share.',
      'Referral traffic had the strongest registration yield. It is a smaller channel, so scale remains uncertain.',
      'Test the practical repair story against the savings story using the same landing page and signup form.',
    ],
    grid: [['Channel', 'Impressions', 'Visits', 'Registrations'],
      ['Email', 12400, 1450, 420], ['Paid social', 64000, 2300, 310], ['Referral', 3900, 850, 275], ['Events', 2200, 390, 98]],
  },
  {
    id: '08-text-heavy', title: 'Continuity tabletop — incident playbook brief', theme: 'professional', slides: 7,
    audience: 'Distribution duty managers', objective: 'Turn a dense operating playbook into a briefing with responsibilities and handoffs.',
    prose: [
      'When dispatch loses its normal routing service, the duty manager opens the continuity log, confirms that the outage affects more than one station, and sends a short acknowledgment to the warehouse lead. Unverified downstream reports should be recorded separately from confirmed failures.',
      'The warehouse lead maintains the priority queue with the dispatch supervisor. Do not move a pending delivery into the confirmed queue unless a carrier has acknowledged the destination, the handoff window, and any cold-storage or safety handling instructions.',
      'The customer desk publishes one approved status notice per update interval. The notice names the affected service, says which deliveries are still being processed, and gives the next time the team expects to publish a verified update.',
      'Once regular routing is available, the duty manager compares the continuity log with the system of record, reconciles open queue entries, checks for duplicate assignments, and records unresolved issues before closing the event.',
    ],
  },
  {
    id: '09-data-heavy', title: 'Harbor Fulfillment — throughput and service mix', theme: 'minimal', slides: 12,
    audience: 'Planning analysts', objective: 'Distinguish volume, handling duration, and on-time performance across hubs.',
    extension: 'xlsx',
    prose: [
      'The Q4 sample includes 16 hubs. Throughput is recorded as completed orders; minutes per order excludes planned downtime.',
      'On-time service and exception rate are separate measures and must not be added to volume or minutes.',
      'Match weekly staffing changes to demand by hub and verify whether savings persist after seasonal peaks.',
    ],
    grid: [['Hub', 'Orders W1', 'Orders W2', 'Orders W3', 'Orders W4', 'Minutes per order', 'On-time %', 'Exception %', 'Staff hours'],
      ...Array.from({ length: 16 }, (_, i) => [
        `Hub ${String(i + 1).padStart(2, '0')}`, 1800 + i * 87, 1920 + i * 65, 1850 + i * 79, 2085 + i * 61,
        11 + (i % 5), 91 + (i % 8), 2 + (i % 4), 380 + 17 * i,
      ])],
  },
];

function payload(name, mimeType, buffer) {
  return { name, mimeType, buffer: Buffer.from(buffer) };
}

async function proseFile(id, lines, extension) {
  if (extension === 'pdf') {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const page = pdf.addPage([612, 792]);
    lines.forEach((line, index) => page.drawText(line, { x: 40, y: 740 - 72 * index,
      size: 11, font, maxWidth: 530, lineHeight: 15 }));
    return payload(`${id}-brief.pdf`, 'application/pdf', await pdf.save());
  }
  if (extension === 'docx') {
    const doc = new Document({ sections: [{ children: lines.map((text) => new Paragraph({ text, spacing: { after: 240 } })) }] });
    return payload(`${id}-brief.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', await Packer.toBuffer(doc));
  }
  return payload(`${id}-brief.txt`, 'text/plain', lines.join('\n'));
}

async function gridFile(id, rows, spreadsheet) {
  if (!spreadsheet) return payload(`${id}-figures.csv`, 'text/csv', rows.map((row) => row.join(',')).join('\n'));
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Quarterly figures').addRows(rows);
  return payload(`${id}-figures.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    await workbook.xlsx.writeBuffer());
}

async function sourceImage(browser) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
  try {
    await page.setContent(`<style>
      body{margin:0;background:#eef2f5;font:22px Arial;color:#192e40;padding:40px}
      main{background:white;border:1px solid #cbd5de;padding:32px}h1{margin:0 0 12px;font-size:44px}
      p{margin:12px 0 30px;color:#526678}.grid{display:grid;gap:14px;grid-template-columns:repeat(3,1fr)}
      article{border:1px solid #bdcdd7;padding:24px;border-radius:8px}strong{display:block;font-size:35px;margin:10px 0;color:#19696c}
      aside{background:#1a3d53;color:white;padding:18px;margin-top:22px}
      </style><main><h1>Atlas Field Hub</h1><p>Synthetic product source · Dispatch shift board</p>
      <div class="grid"><article>OPEN<strong>16</strong>Needs assignment</article><article>IN PROGRESS<strong>24</strong>Technician assigned</article>
      <article>COMPLETED<strong>61</strong>Handoff recorded</article></div><aside>Dispatch queue · All locations · Demonstration data</aside></main>`);
    return payload('atlas-shift-board.png', 'image/png', await page.screenshot());
  } finally { await page.close(); }
}

async function waitFor(read, good, label) {
  for (let i = 0; i < 240; i += 1) {
    const value = await read();
    if (good(value)) return value;
    if (value.processingStatus === 'failed' || value.status === 'failed') {
      assert.fail(`${label}: ${value.processingError ?? value.generation?.error ?? value.error ?? 'failed'}`);
    }
    await delay(125);
  }
  assert.fail(`Timed out: ${label}`);
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1320, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  async function api(method, route, options, expected = 200) {
    const response = await context.request.fetch(`/api${route}`, { method, ...options });
    const body = await response.json();
    assert.equal(response.status(), expected, `${method} ${route}: ${JSON.stringify(body.error)}`);
    return body.data;
  }
  const { ai } = await api('GET', '/health');
  assert.equal(ai.provider, 'mock', 'The audit only uses an already configured mock preview.');
  const email = `phase8-audit-${Date.now()}@slideforge.test`;
  await api('POST', '/auth/register', { data: { name: 'Phase 8 audit', email, password: 'SlideForge-Local-Audit-8A!' } }, 201);
  const { project } = await api('POST', '/projects', { data: { name: 'Phase 8 Stage A visual baselines',
    description: 'Fictional samples for comparison; existing mock pipeline and existing themes only.' } }, 201);
  const projectPath = `/projects/${project._id}`;
  const artifact = (directory, name) => new URL(`${directory}/${name}`, root);
  for (const directory of ['sources', 'decks', 'browser', 'metadata']) {
    await mkdir(new URL(`${directory}/`, root), { recursive: true });
  }
  const image = await sourceImage(browser);

  async function ingest(files) {
    const data = new FormData();
    for (const { name, mimeType, buffer } of files) {
      await writeFile(artifact('sources', name), buffer);
      data.append('files', new Blob([buffer], { type: mimeType }), name);
    }
    const { files: uploaded } = await api('POST', `${projectPath}/files/upload`, { multipart: data }, 201);
    return Promise.all(uploaded.map(({ id }) => waitFor(async () => (await api('GET', `/files/${id}`)).file,
      (file) => file.processingStatus === 'processed', `extract ${id}`)));
  }

  async function baseline(spec, files, atlasPlan) {
    const started = performance.now();
    const readDeck = async (route) => (await api('GET', route)).presentation;
    const { presentation } = await api('POST', `${projectPath}/presentation-plan`, {
      data: { title: spec.title, audience: spec.audience, objective: spec.objective,
        fileIds: files.map(({ id }) => id), slideCount: spec.slides },
    }, 202);
    const route = `/presentations/${presentation.id}`;
    let saved = await waitFor(() => readDeck(route), (deck) => deck.status === 'planned', spec.id);
    const planningMs = Math.round(performance.now() - started);
    if (atlasPlan || saved.visualStyle !== spec.theme) {
      saved = (await api('PATCH', route, { data: {
        planVersion: saved.planVersion, theme: spec.theme, ...(atlasPlan && { presentationPlan: atlasPlan }),
      } })).presentation;
    }
    const renderStart = performance.now();
    const queued = (await api('POST', `${route}/generate`, { data: { planVersion: saved.planVersion } }, 202)).presentation;
    const final = await waitFor(() => readDeck(route), (deck) => deck.generation.hasFile, `render ${spec.id}`);
    const exportMs = Math.round(performance.now() - renderStart);
    assert.equal(final.generation.artifact.jobId, queued.generation.jobId);
    assert.equal(final.generation.artifact.planVersion, final.planVersion);
    const download = await context.request.get(`/api${route}/download`, { params: {
      planVersion: final.planVersion, jobId: final.generation.artifact.jobId,
    } });
    assert.ok(download.ok());
    const bytes = await download.body();
    const zip = await JSZip.loadAsync(bytes);
    const names = Object.keys(zip.files);
    const slideXml = await Promise.all(final.plan.slides.map(({ slideNumber }) =>
      zip.file(`ppt/slides/slide${slideNumber}.xml`).async('string')));
    const duplicateObjectIds = slideXml.flatMap((xml, index) => {
      const seen = new Set();
      const duplicates = new Set();
      for (const [, id] of xml.matchAll(/<p:cNvPr id="(\d+)"/g)) {
        if (seen.has(id)) duplicates.add(id);
        seen.add(id);
      }
      return duplicates.size ? [{ slideNumber: index + 1, ids: [...duplicates] }] : [];
    });
    const packageFacts = {
      slides: names.filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length,
      charts: names.filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name)).length,
      workbooks: names.filter((name) => /^ppt\/embeddings\/.*\.xlsx$/.test(name)).length,
      pictures: names.filter((name) => /^ppt\/media\/[^/]+$/.test(name)).length,
      notes: names.filter((name) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(name)).length,
      tables: slideXml.filter((xml) => xml.includes('<a:tbl>')).length,
      duplicateObjectIds,
    };
    assert.equal(packageFacts.slides, final.plan.slides.length);
    assert.equal(packageFacts.workbooks, packageFacts.charts);
    await writeFile(artifact('decks', `${spec.id}.pptx`), bytes);
    await page.goto(`${baseURL}${route}`);
    const preview = page.getByRole('region', { name: 'Live slide preview' });
    const thumbnails = page.getByRole('complementary', { name: 'Slides' }).locator('.deck-thumbnail');
    await preview.locator('.deck-slide').waitFor();
    assert.equal(await thumbnails.count(), final.plan.slides.length);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const chartSlides = new Set(final.generation.meta.charts.map(({ slideNumber }) => slideNumber));
    const tableSlides = new Set(final.generation.meta.tables.map(({ slideNumber }) => slideNumber));
    const imageSlides = new Set(final.generation.meta.images.map(({ slideNumber }) => slideNumber));
    const directory = new URL(`browser/${spec.id}/`, root);
    await mkdir(directory, { recursive: true });
    for (const slide of final.plan.slides) {
      await thumbnails.nth(slide.slideNumber - 1).click();
      const canvas = preview.locator(`.deck-slide[aria-label^="Slide ${slide.slideNumber}:"]`);
      await canvas.waitFor();
      if (chartSlides.has(slide.slideNumber)) await canvas.locator('.deck-element-chart svg').waitFor();
      if (tableSlides.has(slide.slideNumber)) await canvas.locator('.deck-slide-table').waitFor();
      if (imageSlides.has(slide.slideNumber)) {
        const picture = canvas.locator('.deck-element-image img');
        await picture.waitFor();
        await picture.evaluate((image) => image.decode());
      }
      const file = fileURLToPath(new URL(`slide-${String(slide.slideNumber).padStart(2, '0')}.png`, directory));
      await canvas.screenshot({ path: file, animations: 'disabled' });
    }
    const info = { id: spec.id, title: spec.title, theme: spec.theme, mode: atlasPlan ? 'controlled-atlas' : 'mock-planned',
      presentationId: final.id, planVersion: final.planVersion, sourceFormats: files.map(({ extension }) => extension),
      planningMs, exportMs, planBytes: Buffer.byteLength(JSON.stringify(final.plan)), bytes: bytes.length,
      ...packageFacts, warnings: final.generation.warnings, types: final.plan.slides.map(({ type }) => type),
      slideTitles: final.plan.slides.map(({ title }) => title) };
    await writeFile(artifact('metadata', `${spec.id}.json`), JSON.stringify({ ...info, plan: final.plan }, null, 2));
    console.log(`${spec.id}: ${info.slides} slides, ${info.charts} charts, ${info.tables} tables, ${info.pictures} pictures`);
    return info;
  }

  const manifest = [];
  for (const spec of scenarios) {
    const files = [await proseFile(spec.id, spec.prose, spec.extension)];
    if (spec.grid) files.push(await gridFile(spec.id, spec.grid, spec.extension === 'xlsx'));
    if (spec.image) files.push(image);
    manifest.push(await baseline(spec, await ingest(files)));
  }

  const atlas = allTypesPlan();
  atlas.title = 'Operating review — controlled layout atlas';
  const { grid } = scenarios[0];
  const atlasSources = await ingest([await gridFile('atlas', grid, false), image]);
  const refs = {};
  for (const file of atlasSources) {
    const { document } = await api('GET', `/files/${file.id}/content`);
    const ref = document.sourceReferences.find((entry) => entry.row === 2 || entry.format === 'image');
    assert.ok(ref);
    refs[file.extension] = { fileId: file.id, refKey: refKey(ref) };
  }
  for (const slide of atlas.slides) {
    if (['chart', 'table'].includes(slide.type)) slide.sourceReferences = [refs.csv];
    else if (slide.type === 'image') {
      slide.bodyContent = 'The illustrated dispatch board is a synthetic reference image.';
      slide.keyPoints = ['Open, in-progress, and completed visits are shown separately.'];
      slide.sourceReferences = [refs.png];
    } else slide.sourceReferences = [];
  }
  for (const theme of ['professional', 'minimal', 'dark']) {
    manifest.push(await baseline({ id: `atlas-${theme}`, title: atlas.title, theme, slides: atlas.slides.length,
      audience: atlas.audience, objective: atlas.objective }, atlasSources, atlas));
  }
  assert.deepEqual(pageErrors, []);
  await writeFile(new URL('manifest.json', root), JSON.stringify({ provider: ai.provider, model: ai.model, decks: manifest }, null, 2));
} finally {
  await browser.close();
}
