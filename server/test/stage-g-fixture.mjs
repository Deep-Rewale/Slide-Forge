import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import sharp from 'sharp';
import { Document, ImageRun, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import ExcelJS from 'exceljs';
import { refinementPlan } from './stage-d-refinement-fixture.mjs';
import { pinE, stageEPlan } from './stage-e-fixture.mjs';
import { pictureLayoutPin } from '../src/services/presentation/design/pictureLayouts.js';

export async function makePictureInputs() {
  // Original synthetic subjects, with asymmetric placement to show the crop.
  const render = (width, height, label, design, transparent = false) => {
    const image = sharp(Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 640" preserveAspectRatio="none" width="${width}" height="${height}">
      <defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#132a40"/><stop offset="1" stop-color="#406b7a"/></linearGradient></defs>
      ${transparent ? '' : '<rect width="1000" height="640" fill="url(#g)"/><path d="M0 515H1000" stroke="#72929c"/>'}
      ${design}<text x="50" y="580" font-family="Arial" font-size="34" fill="#e8f1ed" letter-spacing="5">${label}</text>
    </svg>`));
    return (transparent ? image : image.removeAlpha()).png().toBuffer();
  };
  const coast = await render(1500, 650, 'NORTH QUAY', '<path d="M0 420L230 360 480 478 770 290 1000 445V640H0Z" fill="#155568"/>'
    + '<circle cx="820" cy="236" r="116" fill="#f7ba75"/><path d="M0 500Q500 429 1000 504V640H0Z" fill="#0d374c"/>'
    + '<path d="M565 489h185l-18 16H580zM677 430v59m0-55 48 46h-48z" stroke="#f8e4bd" stroke-width="6" fill="#f8e4bd"/>');
  const lamp = await render(800, 1050, 'LAMP / 01', '<ellipse cx="510" cy="500" rx="210" ry="35" fill="#192b3b"/>'
    + '<path d="M388 500h255M510 499l138-245L463 164" stroke="#d4954b" stroke-width="29" fill="none"/>'
    + '<path d="M354 199l138-78 70 76-165 92z" fill="#f1a64f"/><path d="M398 286l-98 176h315L507 225z" fill="#f4ba5b" opacity=".32"/>');
  const transparent = await render(850, 640, '', '<ellipse cx="530" cy="506" rx="210" ry="27" fill="#253742" opacity=".30"/>'
    + '<rect x="310" y="114" width="440" height="383" rx="32" fill="#3c6574"/><rect x="330" y="135" width="395" height="342" rx="26" fill="#a4c9b6"/>'
    + '<rect x="385" y="200" width="282" height="78" rx="10" fill="#215569"/><path d="M398 351h257m-257 37h257" stroke="#3e756d" stroke-width="22"/>', true);
  const screen = await render(1100, 680, 'CONTROL PANEL / 02', '<rect x="110" y="55" width="805" height="450" rx="30" fill="#f2f5f3"/>'
    + '<rect x="151" y="102" width="231" height="358" rx="15" fill="#24455b"/><circle cx="205" cy="164" r="26" fill="#82c3b4"/>'
    + '<path d="M456 205h350M456 280h350M456 355h350M456 430h350" stroke="#c0cdd0" stroke-width="9"/>'
    + '<path d="M458 400l90-105 79 34 91-117 90 37" fill="none" stroke="#1f7b83" stroke-width="15"/>');
  const chart = await render(950, 590, 'SAMPLE STATIONS', '<rect x="90" y="65" width="810" height="428" fill="#edf0e7"/>'
    + '<path d="M150 110v315h675M150 210h675M150 310h675" fill="none" stroke="#71878d" stroke-width="6"/>'
    + '<path d="M220 385l170-100 158 34 180-167" fill="none" stroke="#257781" stroke-width="12"/>'
    + '<g fill="#124a61"><circle cx="220" cy="385" r="16"/><circle cx="390" cy="285" r="16"/><circle cx="548" cy="319" r="16"/><circle cx="728" cy="152" r="16"/></g>');
  const pdf = await PDFDocument.create();
  for (const image of [coast, chart]) {
    const page = pdf.addPage();
    page.drawText('North Quay synthetic field survey', { x: 30, y: 780 });
    page.drawImage(await pdf.embedPng(image), { x: 30, y: 320, width: 520, height: 330 });
  }
  const docx = await Packer.toBuffer(new Document({ sections: [{ children: [
    new Paragraph('Workbench specimen record'),
    new Paragraph({ children: [new ImageRun({ type: 'png', data: lamp, transformation: { width: 240, height: 310 },
      altText: { title: 'Lamp 01', description: 'Brass lamp on a blue board.', name: 'lamp' } })] }),
    new Paragraph({ style: 'Caption', children: [new TextRun('Figure 1. Prototype lamp on the workbench.')] }),
    new Paragraph({ children: [new ImageRun({ type: 'png', data: transparent, transformation: { width: 340, height: 255 },
      altText: { title: 'Instrument', description: 'Enclosure drawing with transparent edges.', name: 'enclosure' } })] }),
  ] }] }));
  const pptx = new PptxGenJS();
  for (const [i, image] of [screen, transparent].entries()) {
    const slide = pptx.addSlide();
    slide.addText(`Technical trial ${i + 1}`, { x: .5, y: .3, w: 5, h: .45 });
    slide.addImage({ data: `image/png;base64,${image.toString('base64')}`,
      altText: i ? 'Green enclosure detail.' : 'Control panel and trend line.', x: 1, y: 1, w: 5, h: 3.2 });
  }
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Calibration');
  sheet.addRow(['Position', 'Samples']);
  sheet.addRow(['Bench', 12]);
  sheet.addRow(['Field', 20]);
  sheet.addRow(['Quay', 16]);
  sheet.addImage(book.addImage({ buffer: screen, extension: 'png' }), { tl: { col: 2, row: 2 }, ext: { width: 550, height: 340 } });
  return [
    ['lamp-prototype.png', 'image/png', lamp],
    ['quay-panorama.jpg', 'image/jpeg', await sharp(coast).jpeg().toBuffer()],
    ['enclosure-study.webp', 'image/webp', await sharp(transparent).webp().toBuffer()],
    ['field-survey.pdf', 'application/pdf', await pdf.save()],
    ['specimen-record.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', docx],
    ['bench-trials.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', await pptx.write({ outputType: 'nodebuffer' })],
    ['calibration.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', await book.xlsx.writeBuffer()],
  ];
}

export async function uploadPictureInputs(db, inputs) {
  const form = new FormData();
  for (const [name, type, bytes] of inputs) form.append('files', new Blob([bytes], { type }), name);
  const result = await db.request('POST', `/projects/${db.project._id}/files/upload`, form);
  assert.equal(result.status, 201, JSON.stringify(result.error));
  const ids = result.data.files.map(({ id }) => id);
  for (let attempt = 0; attempt < 200; attempt++) {
    const snapshot = await db.request('GET', `/projects/${db.project._id}/files`);
    const files = snapshot.data.files.filter(({ id }) => ids.includes(id));
    for (const file of files) assert.notEqual(file.processingStatus, 'failed', `${file.originalName}: ${file.processingError}`);
    if (files.length === ids.length && files.every(({ processingStatus }) => processingStatus === 'processed')) return ids;
    await delay(150);
  }
  assert.fail('Timed out processing the source pictures.');
}

export function makeStageG(assets, { citation, fileId } = {}) {
  const asset = (fileName, index = 0) => assets.filter((item) => item.fileName === fileName)
    .sort((a, b) => (a.locator.page ?? a.locator.slide ?? a.locator.paragraphIndex ?? 0)
      - (b.locator.page ?? b.locator.slide ?? b.locator.paragraphIndex ?? 0))[index];
  const lamp = asset('lamp-prototype.png'), panorama = asset('quay-panorama.jpg'), enclosure = asset('enclosure-study.webp');
  const wordLamp = asset('specimen-record.docx'), wordEnclosure = asset('specimen-record.docx', 1);
  const pdfFigure = asset('field-survey.pdf', 1), pdfQuay = asset('field-survey.pdf');
  const screen = asset('bench-trials.pptx'), officeDetail = asset('bench-trials.pptx', 1);
  const spreadsheet = asset('calibration.xlsx');
  const art = (asset, caption, extra = {}) => {
    assert.ok(asset, `Missing fixture: ${caption}`);
    return { ref: asset.ref, caption, fit: 'contain', purpose: 'evidence', ...extra };
  };
  const cover = { fit: 'cover', purpose: 'illustrative' };
  function figure(theme, title, family, images, content = {}) {
    const type = content.type ?? 'image';
    const prior = refinementPlan(theme, { fileId, citation }).slides.find((item) => item.type === 'image');
    const { asset: _art, continuity: _continuity, material: _material, ...design } = prior.design;
    const slide = pinE({ ...prior, type, title, subtitle: '', keyPoints: [], bodyContent: '', chartRecommendation: null,
      speakerNotes: 'Original synthetic review material. Picture credit is distinct from factual source citations.',
      ...content, design: { ...design, slideId: randomUUID(), ...(images.length && { pictures: { version: 1,
        placements: images.map((item, i) => ({ ...item, slot: i ? 'hero-secondary' : 'hero' })) } }),
        ...(content.chartData && { evidence: { period: 'Calibration run', units: [{ series: 'Samples', unit: 'count' }] },
          visualization: { version: 1, kind: 'chart', form: 'column' } }) } }, family);
    if (['diptych', 'exhibit'].includes(family)) slide.design.layout = pictureLayoutPin(design.theme, family);
    return slide;
  }
  return {
    'product-catalogue': stageEPlan([
      figure('venture', 'Workbench Series / 01', 'product', [art(lamp, 'Prototype lamp', { alt: 'Brass workbench lamp.' })],
        { tableData: { header: ['Item', 'Configuration'], rows: [['Series', 'Workbench'], ['Finish', 'Brass'], ['Status', 'Prototype']] } }),
      figure('atelier', 'A study in brass', 'portrait', [art(lamp, 'Portrait plate', { alt: 'Brass lamp.', ...cover, focal: { x: .6, y: .5 } })]),
      figure('studio-pop', 'Two enclosure studies', 'diptych', [art(enclosure, 'Original enclosure', { alt: 'Transparent enclosure artwork.' }),
        art(wordEnclosure, 'Document specimen')]),
      figure('campaign-signal', 'Campaign creative options', 'diptych', [art(lamp, 'Option A', { alt: 'Brass lamp.' }),
        art(enclosure, 'Option B', { alt: 'Enclosure artwork.' })]),
    ], 'Workbench Series — Product Catalogue'),
    'editorial-and-cinematic': stageEPlan([
      figure('cinematic', 'North Quay', 'reveal', [art(panorama, 'Quay at dusk', { ...cover, focal: { x: .82, y: .55 }, alt: 'Fictional North Quay at dusk.' })]),
      figure('dispatch', 'A wider view of North Quay', 'figure', [art(panorama, 'The full frame', { alt: 'Fictional North Quay at dusk.' })],
        { bodyContent: 'An editorial plate with the complete field of view.' }),
      figure('dispatch', 'Reframing the shoreline', 'figure', [art(panorama, 'Right-weighted crop', {
        ...cover, focal: { x: .86, y: .5 }, alt: 'Right-hand view of the quay.' })]),
      figure('swiss-grid', 'An intentionally empty frame', 'figure', [], { bodyContent: 'When no picture is pinned, the description stays readable.' }),
    ], 'North Quay — Editorial and Cinematic'),
    'document-figures-and-technical': stageEPlan([
      figure('research-folio', 'Stations in the field', 'figure', [art(pdfFigure, 'Full source figure', { ...cover, alt: 'Station line figure with axes.' })]),
      figure('boardroom', 'Prototype inspection', 'exhibit', [{ ref: wordLamp.ref, fit: 'contain', purpose: 'evidence' }],
        { bodyContent: 'The embedded Word figure keeps its authored caption.' }),
      figure('obsidian-systems', 'Control panel before and after', 'diptych', [art(screen, 'Before: dashboard'),
        art(officeDetail, 'After: enclosure detail')]),
      figure('data-intelligence', 'Calibration samples', 'exhibit', [art(spreadsheet, 'Workbook figure', { alt: 'Control panel and trend line.' })],
        { type: 'chart', chartData: { title: 'Sample count', categories: ['Bench', 'Field', 'Quay'],
          series: [{ name: 'Samples', values: [12, 20, 16] }],
          source: { fileId: spreadsheet.ref.fileId, fileName: spreadsheet.fileName, grid: 'Calibration', kind: 'sheet' } } }),
      figure('swiss-grid', 'Two field records', 'diptych', [art(pdfQuay, 'Survey page 1', { alt: 'Fictional quay at dusk.' }),
        art(pdfFigure, 'Survey page 2', { alt: 'Station line figure with axes.' })]),
    ], 'Document Figures and Technical Evidence'),
  };
}
