import {
  AUTOSAVE_DELAY, historyReducer, newSlide, replaceSlide, withSlides,
} from '../../client/src/components/presentation/editorState.js';
import { previewLayout } from '../../client/src/components/presentation/previewLayout.js';
import { resolveTheme } from '../src/services/presentation/pptx/pptxTheme.js';
import { validateGeneratedPptx } from '../src/services/presentation/pptx/pptxValidation.js';

export default async function checkWorkspace({
  check, request, binaryRequest, slideXml, waitForGeneration, planId, userCookie, strangerCookie,
}) {
  const route = `/presentations/${planId}`;
  const post = (suffix, body, cookie = userCookie) => request(route + suffix, { method: 'POST', body, cookie });
  const patch = (body, cookie = userCookie) => request(route, { method: 'PATCH', body, cookie });
  const get = async () => (await request(route, { cookie: userCookie })).json.data.presentation;

  const initial = await get();
  const chart = initial.plan.slides.find((slide) => slide.type === 'chart');
  const table = initial.plan.slides.find((slide) => slide.type === 'table');
  check('workspace loads the existing plan and edit limits', initial.plan.slides.length === 6 && initial.editorLimits.tableRows > 0);
  check('workspace presentation access requires a session', (await request(route)).status === 401);
  check('foreign editor mutation is rejected', (await patch({ theme: 'dark', planVersion: initial.planVersion }, strangerCookie)).status === 404);
  check('preview assets are owner-scoped', (await post('/slide-assets', { kind: 'chart' }, strangerCookie)).status === 404);
  check('single-slide regeneration is owner-scoped', (await post('/slides/1/regenerate', { planVersion: initial.planVersion }, strangerCookie)).status === 404);

  const [chartResult, tableResult] = await Promise.all([
    post('/slide-assets', { kind: 'chart', chartType: 'column', sourceReferences: chart.sourceReferences }),
    post('/slide-assets', { kind: 'table', sourceReferences: table.sourceReferences }),
  ]);
  const chartData = chartResult.json.data.asset;
  const tableData = tableResult.json.data.asset;
  check('chart preview is seeded from a real source grid before generation', chartData.series[0].values.length === chartData.categories.length);
  check('table preview is seeded from a real source grid', tableData.rows.length > 0 && Boolean(tableData.source.fileId));
  check('preview exposes bounded visual data without storage paths', !/storagePath|generatedFilePath|textBlocks/.test(JSON.stringify([chartResult.json, tableResult.json])));

  const initialSnapshot = { plan: initial.plan, theme: 'professional' };
  let history = { past: [], present: initialSnapshot, future: [], group: null };
  const edit = (update, group) => { history = historyReducer(history, { type: 'edit', update, group }); };
  edit((draft) => ({ ...draft, plan: replaceSlide(draft.plan, 0, (slide) => ({ ...slide, title: 'Workspace title' })) }), 'title');
  edit((draft) => ({ ...draft, plan: replaceSlide(draft.plan, 0, (slide) => ({ ...slide, title: 'Workspace title edit' })) }), 'title');
  check('grouped text edits leave untouched slide objects stable', history.past.length === 1 && history.present.plan.slides[1] === initial.plan.slides[1]);
  history = historyReducer(history, { type: 'undo' });
  check('undo restores the prior plan snapshot', history.present === initialSnapshot);
  history = historyReducer(history, { type: 'redo' });
  check('redo restores the entire grouped edit', history.present.plan.slides[0].title === 'Workspace title edit');
  const reordered = withSlides(history.present.plan, [
    newSlide('blank'),
    ...history.present.plan.slides.slice(1).reverse(),
    history.present.plan.slides[0],
  ]);
  check('add and reorder use sequential slide numbers', reordered.slides.length === 7 && reordered.slides.every((slide, index) => slide.slideNumber === index + 1));
  const draft = withSlides(reordered, reordered.slides.filter((slide) => slide.type !== 'agenda'));
  check('deletion updates the plan slide count', draft.slides.length === 6 && draft.estimatedSlideCount === 6);
  check('autosave uses a debounce interval within the supported range', AUTOSAVE_DELAY >= 800 && AUTOSAVE_DELAY <= 1500);

  const oldExport = await post('/generate', { planVersion: initial.planVersion });
  check('existing revision renders through the Phase 4 endpoint', oldExport.status === 202 && (await waitForGeneration(planId, userCookie)).state === 'generated');
  const invalid = await patch({ presentationPlan: { ...draft, slides: [] }, planVersion: initial.planVersion });
  check('malformed workspace plan is rejected', invalid.status === 400);
  check('plan mutation requires an expected revision', (await patch({ theme: 'dark' })).status === 400);
  const untrusted = structuredClone(draft);
  untrusted.slides[0].sourceReferences = [{ fileId: '0'.repeat(24), refKey: 'pdf:p999' }];
  check('forged source references cannot be saved', (await patch({ presentationPlan: untrusted, planVersion: initial.planVersion })).status === 422);

  const title = 'Workspace title edit';
  const note = 'Workspace export speaker notes';
  const chartTitle = 'Adjusted quarterly chart';
  const header = 'Edited table header';
  const edited = {
    ...draft,
    slides: draft.slides.map((slide) => {
      if (slide.type === 'chart') return {
        ...slide,
        chartRecommendation: { chartType: 'horizontalBar', description: 'Source chart with manual edits' },
        chartData: {
          ...chartData,
          title: chartTitle,
          series: chartData.series.map((series, i) => i ? series : { name: 'Edited series', values: [2468, ...series.values.slice(1)] }),
        },
      };
      if (slide.type === 'table') return { ...slide, tableData: { ...tableData, header: [header, ...tableData.header.slice(1)] } };
      if (slide.title === title) return {
        ...slide, type: 'text', speakerNotes: note, bodyContent: 'Edited slide body',
        textPlacement: { title: { x: 0.20, y: 0.1, w: 0.6, h: 0.12, align: 'right' } },
      };
      return slide;
    }),
  };
  const revisedLayout = previewLayout(edited.slides.at(-1), edited, resolveTheme('dark'));
  check('live preview uses the plan and normalized placement', revisedLayout.some((item) => item.kind === 'title' && item.value === title && item.rect.x === 0.2 && item.align === 'right'));
  check('live preview does not show speaker notes on the canvas', !revisedLayout.some((item) => item.value === note));
  const malformedChart = structuredClone(edited);
  malformedChart.slides.find((slide) => slide.type === 'chart').chartData.series[0].values = [];
  check('chart series cannot be saved with mismatched lengths', (await patch({ presentationPlan: malformedChart, planVersion: initial.planVersion })).status === 400);
  const savedResponse = await patch({ presentationPlan: edited, theme: 'dark', planVersion: initial.planVersion });
  check('content, theme and ordering save together', savedResponse.status === 200);
  const saved = await get();
  check('reloading returns theme and a new plan revision', saved.visualStyle === 'dark' && saved.planVersion === initial.planVersion + 1);
  check('layout changes, text and notes persist', saved.plan.slides.at(-1).bodyContent === 'Edited slide body' && saved.plan.slides.at(-1).speakerNotes === note);
  check('chart edits preserve verified source and edited values', saved.plan.slides.find((slide) => slide.type === 'chart').chartData.source.fileId === chartData.source.fileId &&
    saved.plan.slides.find((slide) => slide.type === 'chart').chartData.series[0].values[0] === 2468);
  check('table header edits persist', saved.plan.slides.find((slide) => slide.type === 'table').tableData.header[0] === header);
  check('verified source labels survive save', saved.plan.slides.some((slide) => slide.sourceReferences.some((ref) => ref.fileName && ref.label)));
  check('previous export is marked stale and is not advertised for download', saved.generation.stale && !saved.generation.hasFile);
  check('stale export download is rejected', (await binaryRequest(`${route}/download`, userCookie)).status === 409);
  check('out-of-date save does not overwrite the newer revision', (await patch({ theme: 'minimal', planVersion: initial.planVersion })).status === 409);
  check('out-of-date export request is rejected', (await post('/generate', { planVersion: initial.planVersion })).status === 409);

  const slideIndex = saved.plan.slides.length - 1;
  const suggestion = await post(`/slides/${slideIndex + 1}/regenerate`, { planVersion: saved.planVersion, instruction: 'Make this slide concise.' });
  check('AI can suggest a revision for exactly one slide', suggestion.status === 200 && suggestion.json.data.slide.title.endsWith('Revised'));
  check('single-slide suggestion does not mutate the persisted plan', JSON.stringify((await get()).plan) === JSON.stringify(saved.plan));
  const failedRevision = await post(`/slides/${slideIndex + 1}/regenerate`, { planVersion: saved.planVersion, instruction: '[mock:malformed]' });
  check('failed AI revision leaves all saved slides unchanged', failedRevision.status === 422 && JSON.stringify((await get()).plan) === JSON.stringify(saved.plan));
  const adopted = replaceSlide(saved.plan, slideIndex, () => suggestion.json.data.slide);
  const adoptedResponse = await patch({ presentationPlan: adopted, planVersion: saved.planVersion });
  const final = adoptedResponse.json.data.presentation;
  check('accepting a revision changes only the target slide', adoptedResponse.status === 200 &&
    JSON.stringify(final.plan.slides.slice(0, slideIndex)) === JSON.stringify(saved.plan.slides.slice(0, slideIndex)));

  const started = await post('/generate', { planVersion: final.planVersion });
  const status = await waitForGeneration(planId, userCookie);
  check('re-export records the revision it rendered', started.status === 202 && status.generatedPlanVersion === final.planVersion && !status.stale);
  const file = await binaryRequest(`${route}/download?planVersion=${final.planVersion}`, userCookie);
  const { zip, all } = await slideXml(file.buffer);
  check('updated export contains edited slide text and native table', file.status === 200 && all.includes('Edited slide body') && all.includes(header) && all.includes('<a:tbl>'));
  const charts = await Promise.all(Object.keys(zip.files).filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name))
    .map((name) => zip.file(name).async('string')));
  check('updated export contains the new chart title, edited numeric data and bar direction', charts.some((xml) =>
    xml.includes(chartTitle) && xml.includes('2468') && /<c:barDir val="bar"/.test(xml)));
  const notes = await zip.file(`ppt/notesSlides/notesSlide${slideIndex + 1}.xml`).async('string');
  check('updated speaker notes are in the PPTX notes part only', notes.includes(note) && !all.includes(note));
  check('updated export uses the selected theme and passes package validation', all.includes('0E1621') &&
    (await validateGeneratedPptx(file.buffer, { expectedSlideCount: final.plan.slides.length, expectedTitle: final.plan.title, expectNotes: true })).ok);
}
