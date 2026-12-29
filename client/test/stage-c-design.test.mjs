import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { makeStageCPlan, pilotCsv, pilotRows } from '../../server/test/stage-c-fixture.mjs';
import { mongoBinary, startStageH, until } from '../../server/test/stage-h-fixture.mjs';
import { resolveDesignSlide } from '../../server/src/services/presentation/design/resolveSlide.js';

test('live Stage C workspace uses saved pins for preview, editing, restore and real export',
  { skip: !mongoBinary, timeout: 75_000 }, async (t) => {
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
    const { createDeck, Presentation, UploadedFile, DocumentContent, request, cookieFor, origin } = await startStageH(t);
    const { deck, route, file, document, plan: initial } = await createDeck();
    await UploadedFile.updateOne({ _id: file._id }, { originalName: 'pilot-log.csv' });
    await DocumentContent.updateOne({ _id: document._id }, {
      fileName: 'pilot-log.csv',
      tables: [{ name: 'Pilot log', header: ['Week', 'Repair rate (%)', 'Visits (count)'], rows: pilotRows }],
      textBlocks: [{ source: { format: 'csv', row: 2 }, type: 'text', text: 'Week 1,38,20' }],
    });
    const citation = {
      ...initial.slides[0].sourceReferences[0], fileName: 'pilot-log.csv',
    };
    await Presentation.updateOne({ _id: deck._id }, {
      $set: { 'plan.slides.$[].sourceReferences': [citation] },
    });
    const plan = makeStageCPlan({ fileId: String(file._id), citation });
    const legacy = { ...plan, slides: plan.slides.map(({ design, ...slide }) => slide) };
    async function api(method, suffix, body, status = 200) {
      const result = await request(method, `${route}${suffix}`, body);
      assert.equal(result.status, status, JSON.stringify(result.error));
      return result.data ?? result.bytes;
    }
    const read = async () => (await api('GET', '')).presentation;
    const saved = (version) => until(read, ({ planVersion }) => planVersion >= version);
    const output = process.env.SLIDEFORGE_STAGE_C_REVIEW ? resolve(process.env.SLIDEFORGE_STAGE_C_REVIEW) : null;
    const vite = await createServer({ server: { host: '127.0.0.1', port: 0, proxy: {
      '/api': { target: origin, changeOrigin: true },
    } }, logLevel: 'error' });
    await vite.listen();
    const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
    const { default: env } = await import('../../server/src/config/env.js');
    env.cors.origins.push(base);
    t.after(() => vite.close());
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ baseURL: base, viewport: { width: 1760, height: 1100 }, reducedMotion: 'reduce' });
    const [name, value] = cookieFor().split('=');
    await context.addCookies([{ name, value, url: base }]);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(10_000);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const canvas = page.locator('.deck-zoom-frame .deck-slide');
    const thumbnail = (index) => page.getByLabel('Slide thumbnails').getByRole('button').nth(index);
    const manifest = [];

    async function capture(name, planVersion, layouts) {
      await page.goto(route);
      await canvas.waitFor();
      await api('POST', '/generate', { planVersion }, 202);
      const exported = await until(async () => (await api('GET', '/status')).status,
        ({ state }) => ['generated', 'failed'].includes(state));
      assert.equal(exported.state, 'generated', exported.error);
      const pptx = await api('GET', `/download?planVersion=${planVersion}&jobId=${exported.artifact.jobId}`);
      if (output) {
        await mkdir(join(output, 'browser', name), { recursive: true });
        await mkdir(join(output, 'decks'), { recursive: true });
        await writeFile(join(output, 'decks', `${name}.pptx`), pptx);
      }
      const deck = (await read()).plan;
      for (const [index, layout] of layouts.entries()) {
        await thumbnail(index).click();
        assert.equal(await canvas.getAttribute('data-resolved-layout'), layout);
        if (layout) {
          const scene = resolveDesignSlide(deck.slides[index], deck);
          const expected = scene.elements.find(({ slot }) => slot === 'title');
          const element = canvas.locator(`[data-element-id="${expected.id}"]`);
          const bounds = await canvas.boundingBox();
          const box = await element.boundingBox();
          assert.ok(Math.abs((box.x - bounds.x) / bounds.width - expected.box.x / scene.canvas.width) < .002);
          assert.ok(Math.abs(box.height / bounds.height - expected.box.h / scene.canvas.height) < .003);
          for (const image of await canvas.locator('img').all()) {
            await image.evaluate((node) => node.decode());
          }
        }
        if (output) await canvas.screenshot({ path: join(output, 'browser', name, `slide-${index + 1}.png`) });
      }
      manifest.push({ name, pptxBytes: pptx.length, warnings: exported.warnings, slides: layouts.length });
    }

    await api('PATCH', '', { planVersion: 0, presentationPlan: legacy });
    await capture('legacy-brief', 1, [null, null, null, null, null]);
    await api('PATCH', '', { planVersion: 1, presentationPlan: plan });
    const { version } = await api('POST', '/versions', { planVersion: 2, name: 'Review fixtures' }, 201);
    await capture('opt-in-fixtures', 2, ['full-bleed-hero', 'plot-ledger', 'quiet-intertitle', 'unit-ledgers', null]);
    if (output) {
      await writeFile(join(output, 'pilot-log.csv'), `${pilotCsv}\n`);
      await writeFile(join(output, 'browser-manifest.json'), JSON.stringify(manifest, null, 2));
    }

    await thumbnail(0).click();
    const uuid = plan.slides[0].design.slideId;
    const headline = canvas.getByRole('button', { name: 'Slide title' });
    const top = () => headline.evaluate((node) => parseFloat(node.style.top));
    const originalTop = await top();
    await headline.press('Enter');
    await canvas.locator('[data-selected][data-element-id$="/title"]').waitFor();
    await headline.press('ArrowUp');
    await until(top, (y) => y < originalTop);
    const changed = await saved(3);
    assert.equal(changed.plan.slides[0].design.slideId, uuid);
    assert.ok(changed.plan.slides[0].textPlacement.title.y > 0);
    await button('Undo').click();
    await until(top, (y) => Math.abs(y - originalTop) < .001);
    await button('Redo').click();
    await until(top, (y) => y < originalTop);
    await button('Duplicate').click();
    await saved(4);
    const copies = (await read()).plan.slides;
    assert.notEqual(copies[1].design.slideId, uuid);
    assert.equal(copies[1].design.continuity, undefined);
    await button('Move down').click();
    await saved(5);
    assert.equal((await read()).plan.slides[2].design.slideId, copies[1].design.slideId);

    await button('Version history').click();
    const history = page.getByRole('dialog', { name: 'Version history' });
    await history.getByRole('button', { name: /Review fixtures/ }).click();
    const preview = history.getByRole('region', { name: 'Historical slide preview' });
    assert.equal(await preview.locator('.deck-slide').getAttribute('data-resolved-layout'), 'full-bleed-hero');
    await history.getByRole('button', { name: 'Restore checkpoint' }).click();
    await history.getByRole('button', { name: 'Confirm restore' }).click();
    await saved(6);
    await history.waitFor({ state: 'hidden' });
    await button('Undo').click();
    await saved(7);
    assert.equal((await read()).plan.slides[2].design.slideId, copies[1].design.slideId);
    await button('Redo').click();
    await saved(8);
    await page.reload();
    await canvas.waitFor();
    assert.equal(await canvas.getAttribute('data-resolved-layout'), 'full-bleed-hero');
    assert.equal((await read()).plan.slides[0].design.slideId, uuid);
    assert.deepEqual(errors, []);
  });
