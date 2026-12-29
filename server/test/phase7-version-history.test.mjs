import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';

test('Stage H history on standalone MongoDB', { skip: !mongoBinary, timeout: 60_000 }, async (t) => {
  const { request, createDeck, Presentation, DocumentContent, stranger, project } = await startStageH(t);
  const { VERSION_LIMITS, versionSchema } = await import('../src/validators/versionSchemas.js');
  const { compareVersions } = await import('../src/services/presentation/versionComparison.js');
  const { resolveTheme } = await import('../src/services/presentation/pptx/pptxTheme.js');
  const get = (route) => request('GET', route);
  const post = (route, body) => request('POST', route, body);
  const patch = (route, body) => request('PATCH', route, body);

  await t.test('real extraction and mock planning produce one initial checkpoint; regenerate preserves the prior edit', async () => {
    const form = new FormData();
    form.append('files', new Blob(['Region,Sales\nNorth,120\nSouth,95'], { type: 'text/csv' }), 'data.csv');
    const upload = await post(`/projects/${project._id}/files/upload`, form);
    assert.equal(upload.status, 201, JSON.stringify(upload.error));
    const file = upload.data.files[0];
    await until(() => get(`/files/${file.id}`), ({ data }) => data?.file?.processingStatus === 'processed');
    const created = await post(`/projects/${project._id}/presentation-plan`, { fileIds: [file.id], title: 'Results', slideCount: 6 });
    assert.equal(created.status, 202, JSON.stringify(created.error));
    const path = `/presentations/${created.data.presentation.id}`;
    const { data: { presentation } } = await until(() => get(path), ({ data }) => data?.presentation?.status === 'planned');
    const history = await get(`${path}/versions`);
    assert.equal(history.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(history.data.versions.map(({ reason, planVersion }) => [reason, planVersion]), [['initial', 0]]);
    assert.equal((await patch(path, { planVersion: 0, presentationPlan: { ...presentation.plan, title: 'Edited results' } })).status, 200);
    assert.equal((await get(`${path}/versions`)).data.versions.length, 1);
    assert.equal((await post(`${path}/regenerate`, {})).status, 202);
    const rotated = await get(`${path}/versions`);
    assert.equal(rotated.data.versions[0].reason, 'before-regeneration');
    assert.equal(rotated.data.versions[0].title, 'Edited results');
    await until(() => get(path), ({ data }) => data?.presentation?.status === 'planned');
    assert.equal((await post(`${path}/regenerate`, { objective: 'mock:malformed' })).status, 202);
    const failed = await until(() => get(path), ({ data }) => data?.presentation?.status === 'failed');
    assert.equal(failed.data.presentation.plan, null);
    const recovery = await post(`${path}/versions/${rotated.data.versions[0].id}/restore`,
      { planVersion: failed.data.presentation.planVersion, confirmed: true });
    assert.equal(recovery.status, 200, JSON.stringify(recovery.error));
    assert.equal(recovery.data.presentation.plan.title, 'Edited results');
    assert.equal(recovery.data.presentation.planVersion, 4);
  });

  await t.test('strict owner-scoped preview, deduped writes, confirmed atomic restore, and stale approvals', async () => {
    const { deck, plan, route } = await createDeck();
    const history = `${route}/versions`;
    assert.equal((await request('GET', history, undefined, null)).status, 401);
    assert.equal((await request('GET', history, undefined, stranger)).status, 404);
    assert.equal((await get(`${history}?before=no`)).status, 400);
    assert.equal((await post(history, { name: 'Before changes', planVersion: 0, plan })).status, 400);
    const input = { name: 'Before changes', planVersion: 0 };
    const saved = await Promise.all([post(history, input), post(history, input)]);
    assert.deepEqual(saved.map(({ status }) => status).sort(), [200, 201]);
    const id = saved[0].data.version.id;
    assert.equal(saved[1].data.version.id, id);
    const endpoint = `${history}/${id}`;
    const { data: versionPage } = await get(history);
    assert.equal(versionPage.versions[0].plan, undefined);
    assert.equal(versionPage.versions[0].fingerprint, undefined);
    assert.equal((await request('GET', endpoint, undefined, stranger)).status, 404);
    assert.equal((await get(`${history}/${randomUUID()}`)).status, 404);
    const edit = structuredClone(plan);
    edit.title = 'Revised quarterly review';
    edit.slides[1].title = 'Overview';
    assert.equal((await patch(route, { planVersion: 0, presentationPlan: edit, theme: 'dark' })).status, 200);
    const before = await Presentation.findById(deck._id).select('+versionHistory').lean();
    const { title: _title, slideCount: _count, sourceCount: _sources, ...snapshot } = structuredClone(before.versionHistory[0]);
    snapshot.plan.slides[3].chartData.source.unexpected = true;
    assert.equal(versionSchema.safeParse(snapshot).success, false);
    const { data: detail } = await get(endpoint);
    assert.deepEqual(detail.version.plan, plan);
    assert.equal(detail.comparison.themeChanged, true);
    assert.equal(detail.comparison.titleChanged, true);
    assert.equal(detail.comparison.changed[0].basis, 'identical-body');
    assert.deepEqual(await Presentation.findById(deck._id).select('+versionHistory').lean(), before);
    assert.equal((await post(`${endpoint}/restore`, { planVersion: 1, confirmed: false })).status, 400);
    assert.equal((await post(`${endpoint}/restore`, { planVersion: 0, confirmed: true })).status, 409);

    const critiquePlan = structuredClone(edit);
    critiquePlan.slides[1].subtitle = '';
    delete critiquePlan.slides[1].textPlacement;
    assert.equal((await patch(route, { planVersion: 1, presentationPlan: critiquePlan })).status, 200);
    assert.equal((await post(`${route}/quality/critique`, { planVersion: 2 })).status, 202);
    const critique = await until(() => get(`${route}/quality/critique`), ({ data }) => data?.critique?.status === 'current');
    const findingId = critique.data.critique.report.findings.find(({ scope }) => scope === 'slide').id;
    const refinement = await post(`${route}/quality/refinements`, { planVersion: 2, findingId, critiqueAnalyzedAt: critique.data.critique.report.analyzedAt });
    assert.equal(refinement.status, 202, JSON.stringify(refinement.error));
    const proposalId = refinement.data.refinement.latest.id;
    const ready = await until(() => get(`${route}/quality/refinements/${proposalId}/status`), ({ data }) => ['ready', 'failed'].includes(data?.refinement?.latest?.status));
    assert.equal(ready.data.refinement.latest.status, 'ready', ready.data.refinement.latest.error);
    await post(`${route}/quality/analyze`, {});
    const quality = await until(() => get(`${route}/quality`), ({ data }) => data?.quality?.status === 'current');
    const approval = { planVersion: 2, reportUpdatedAt: quality.data.quality.report.updatedAt,
      findingIds: [quality.data.quality.report.findings.find(({ autoFixable }) => autoFixable).id] };
    const preview = await post(`${route}/quality/fixes/preview`, approval);
    assert.equal(preview.status, 200, JSON.stringify(preview.error));
    const restore = { planVersion: 2, confirmed: true };
    const results = await Promise.all([post(`${endpoint}/restore`, restore), post(`${endpoint}/restore`, restore)]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409], JSON.stringify(results.map(({ error }) => error)));
    const result = results.find(({ status }) => status === 200).data;
    assert.equal(result.presentation.planVersion, 3);
    assert.deepEqual(result.presentation.plan, plan);
    assert.equal(result.presentation.visualStyle, resolveTheme(before.versionHistory[0].theme).id);
    assert.equal(result.quality.status, 'queued');
    const after = await Presentation.findById(deck._id).select('+versionHistory').lean();
    assert.equal(after.versionHistory[0].id, id);
    assert.equal(after.versionHistory[1].reason, 'before-restore');
    assert.equal(after.versionHistory[1].originatingVersionId, id);
    assert.equal(after.versionHistory[1].plan.title, edit.title);
    assert.equal((await get(`${route}/quality/critique`)).data.critique.status, 'stale');
    assert.equal((await get(`${route}/quality/refinements/${proposalId}/status`)).data.refinement.latest.status, 'stale');
    assert.equal((await post(`${route}/quality/fixes/apply`, {
      ...approval, confirmed: true, confirmationToken: preview.data.preview.confirmationToken,
    })).status, 409);
    const refreshed = await until(() => get(`${route}/quality`), ({ data }) => data?.quality?.status === 'current');
    assert.equal(refreshed.data.quality.report.presentationVersion, 3);
    const review = await get(`${route}/export-review`);
    assert.equal(review.status, 200);
    assert.equal(review.data.exportReview.unresolved, refreshed.data.quality.report.summary.total);
  });

  await t.test('pagination, count and age retention, deletion, unavailable extraction and corrupted records', async () => {
    const { deck, document, route } = await createDeck();
    const history = `${route}/versions`;
    const ids = [];
    for (let number = 0; number < VERSION_LIMITS.count + 1; number += 1) {
      const result = await post(history, { name: `Checkpoint ${number}`, planVersion: 0 });
      assert.equal(result.status, 201);
      ids.push(result.data.version.id);
    }
    const newest = (await get(history)).data;
    const older = (await get(`${history}?before=${newest.next}`)).data;
    assert.deepEqual([...newest.versions, ...older.versions].map(({ id }) => id), ids.slice(1).reverse());
    assert.equal(older.next, null);
    assert.equal((await get(`${history}/${ids[0]}`)).status, 404);
    await Presentation.collection.updateOne({ _id: deck._id, 'versionHistory.id': ids[1] },
      { $set: { 'versionHistory.$.createdAt': '2000-01-01T00:00:00.000Z' } });
    assert.equal((await get(`${history}/${ids[1]}`)).status, 404);
    await Presentation.collection.updateOne({ _id: deck._id, 'versionHistory.id': ids[2] },
      { $set: { 'versionHistory.$.plan.title': 'Tampered' } });
    assert.equal((await get(`${history}/${ids[2]}`)).status, 422);
    await DocumentContent.updateOne({ _id: document._id }, { $inc: { processingRevision: 1 } });
    const last = `${history}/${ids.at(-1)}`;
    const detail = (await get(last)).data;
    assert.equal(detail.canRestore, false);
    assert.match(detail.sourceWarning, /changed/);
    assert.equal(detail.comparison.sourceChanged, true);
    const inlineAsset = await get(`${last}/slides/4/asset`);
    assert.equal(inlineAsset.status, 200);
    assert.deepEqual(inlineAsset.data.asset.categories, ['North', 'South']);
    assert.equal((await post(`${last}/restore`, { planVersion: 0, confirmed: true })).status, 409);
    assert.equal((await request('DELETE', route)).status, 200);
    assert.equal(await Presentation.exists({ _id: deck._id }), null);
    assert.equal((await get(last)).status, 404);
  });

  await t.test('comparison is deterministic and does not guess duplicate identities', () => {
    const slide = (slideNumber, title, bodyContent) => ({ slideNumber, title, bodyContent });
    const historical = { theme: 'professional', plan: { title: 'Deck',
      slides: [slide(1, 'A', 'One'), slide(2, 'B', 'Two'), slide(3, 'Repeat', 'Same'), slide(4, 'Repeat', 'Same')] } };
    const after = { title: 'Deck', slides: [slide(1, 'B', 'Two'), slide(2, 'A renamed', 'One'), slide(3, 'Repeat', 'Same')] };
    const comparison = compareVersions(historical, after, 'professional');
    assert.deepEqual(comparison, compareVersions(historical, after, 'professional'));
    assert.deepEqual(comparison.changed.map(({ historicalSlide, reordered, categories }) => [historicalSlide, reordered, categories]),
      [[1, true, ['title']], [2, true, []]]);
    assert.equal(comparison.uncertain, true);
    assert.deepEqual(comparison.historicalOnly.map(({ slideNumber }) => slideNumber), [3, 4]);
    assert.deepEqual(comparison.currentOnly.map(({ slideNumber }) => slideNumber), [3]);
  });
});
