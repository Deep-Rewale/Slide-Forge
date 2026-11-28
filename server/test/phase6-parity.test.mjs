import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import JSZip from 'jszip';
import { allTypesPlan, numericSourceDocuments, imageSourceDocuments } from './phase4-fixtures.mjs';
import { previewLayout } from '../../client/src/components/presentation/previewLayout.js';
import { deriveChartData, deriveTableData } from '../src/services/presentation/pptx/pptxData.js';
import { resolveTheme } from '../src/services/presentation/pptx/pptxTheme.js';
import { renderPresentation } from '../src/services/presentation/pptx/pptxRenderer.js';

test('fixture preview and export agree on content and visual type across shipped themes', async () => {
  const plan = allTypesPlan();
  const png = await fs.readFile('test/fixtures/sample.png');
  const sourceDocuments = [...numericSourceDocuments(), ...imageSourceDocuments(png.toString('base64'))];
  for (const name of ['professional', 'minimal', 'dark']) {
    const theme = resolveTheme(name);
    const result = await renderPresentation({ presentationPlan: plan, theme, sourceDocuments });
    const zip = await JSZip.loadAsync(result.buffer);
    const imageXml = await zip.file('ppt/slides/slide13.xml').async('string');
    assert.match(imageXml, /<p:pic>/);
    assert.equal((imageXml.match(/<a:buChar\b/g) || []).length, 1, `${name}: one native bullet per key point`);
    for (const type of ['title', 'agenda', 'chart', 'table', 'conclusion']) {
      const slide = plan.slides.find((item) => item.type === type);
      const asset = type === 'chart' ? deriveChartData({ slide, sourceDocuments, fallbackChartType: 'column' })
        : type === 'table' ? deriveTableData({ slide, sourceDocuments }) : null;
      const preview = previewLayout(slide, plan, theme, asset);
      const xml = await zip.file(`ppt/slides/slide${slide.slideNumber}.xml`).async('string');
      assert.ok(preview.some((item) => item.kind === 'title' && item.value));
      assert.ok(xml.includes(slide.title), `${name}/${type}: expected editable title`);
      assert.ok(preview.every(({ rect }) => Object.values(rect).every(Number.isFinite)));
      assert.ok(preview.every((item) => item.kind !== 'speakerNotes'));
      if (type === 'agenda') {
        assert.equal(preview.find((item) => item.kind === 'keyPoints')?.ordered, true);
        assert.match(xml, /<a:buAutoNum/);
      }
      if (type === 'chart') {
        assert.ok(preview.find((item) => item.kind === 'chart')?.value?.series.length);
        assert.match(xml, /<c:chart/);
      }
      if (type === 'table') {
        assert.ok(preview.find((item) => item.kind === 'table')?.value?.rows.length);
        assert.match(xml, /<a:tbl>/);
      }
    }
  }
});
