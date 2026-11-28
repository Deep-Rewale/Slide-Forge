/**
 * Generates the real binary fixtures used by the Phase 2 smoke tests.
 *
 * Every fixture is produced by the same libraries the parsers use at
 * runtime, so tests exercise genuine file formats rather than mocks:
 *
 *   sample.pdf   pdf-lib          2 pages, headings + body copy
 *   sample.docx  docx             headings, bullets, a real table
 *   sample.xlsx  exceljs          two worksheets
 *   sample.csv   plain text       hand-written rows
 *   sample.pptx  pptxgenjs        title / bullets / table slides
 *   sample.txt   plain text       hand-written lines
 *   sample.png   pngjs            rendered with a built-in 5x7 bitmap font
 *
 * Run with: npm run fixtures
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';
import pptxgen from 'pptxgenjs';
import { PNG } from 'pngjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, '..', 'test', 'fixtures');

// --- tiny 5x7 bitmap font (uppercase + digits) -----------------------------
// Rows use '#' for ink and '.' for paper. Only the characters the image
// fixture needs are defined; the generator fails loudly if a string needs
// something else.
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.###.', '#....', '#....', '.###.', '....#', '....#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '..#..', '.#...', '#....', '#####'],
  3: ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

const GLYPH_W = 5;
const GLYPH_H = 7;

/** Rasterise uppercase text onto a white PNG and return its bytes. */
function renderTextPng(lines, { scale = 7, margin = 40, lineGap = 3 } = {}) {
  const perChar = (GLYPH_W + 1) * scale;
  const width = Math.max(...lines.map((line) => line.length)) * perChar + margin * 2;
  const lineHeight = (GLYPH_H + lineGap) * scale;
  const height = lines.length * lineHeight + margin * 2;

  const png = new PNG({ width, height });
  // White background.
  png.data.fill(255);
  for (let i = 3; i < png.data.length; i += 4) png.data[i] = 255;

  const setPixel = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = (width * y + x) << 2;
    png.data[idx] = 0;
    png.data[idx + 1] = 0;
    png.data[idx + 2] = 0;
    png.data[idx + 3] = 255;
  };

  lines.forEach((line, lineIndex) => {
    const originX = margin;
    const originY = margin + lineIndex * lineHeight;
    [...line.toUpperCase()].forEach((char, charIndex) => {
      const glyph = FONT[char];
      if (!glyph) throw new Error(`Bitmap font has no glyph for "${char}"`);
      for (let row = 0; row < GLYPH_H; row += 1) {
        for (let col = 0; col < GLYPH_W; col += 1) {
          if (glyph[row][col] !== '#') continue;
          const x0 = originX + charIndex * perChar + col * scale;
          const y0 = originY + row * scale;
          for (let dy = 0; dy < scale; dy += 1) {
            for (let dx = 0; dx < scale; dx += 1) setPixel(x0 + dx, y0 + dy);
          }
        }
      }
    });
  });

  return PNG.sync.write(png);
}

async function makePdf() {
  const doc = await PDFDocument.create();
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const heading = await doc.embedFont(StandardFonts.HelveticaBold);
  const black = rgb(0.1, 0.1, 0.1);

  const drawLines = (page, lines, { x, y, size, font, gap }) => {
    lines.forEach((text, index) => {
      page.drawText(text, { x, y: y - index * gap, size, font, color: black });
    });
  };

  const page1 = doc.addPage([612, 792]);
  page1.drawText('Quarterly Business Review', { x: 56, y: 720, size: 26, font: heading, color: black });
  page1.drawText('Revenue Highlights', { x: 56, y: 668, size: 17, font: heading, color: black });
  drawLines(
    page1,
    [
      'Revenue grew 18 percent year over year, driven by',
      'strong demand in North America and Europe.',
      'Subscription revenue now accounts for 64 percent',
      'of the total, up from 51 percent last year.',
    ],
    { x: 56, y: 640, size: 12, font: body, gap: 20 },
  );

  const page2 = doc.addPage([612, 792]);
  page2.drawText('Outlook', { x: 56, y: 720, size: 17, font: heading, color: black });
  drawLines(
    page2,
    [
      'We expect continued growth in the fourth quarter',
      'with margin expansion of 120 basis points.',
      'North America grew 22 percent in the third quarter.',
    ],
    { x: 56, y: 692, size: 12, font: body, gap: 20 },
  );

  const bytes = await doc.save();
  await fs.writeFile(path.join(outDir, 'sample.pdf'), bytes);
}

async function makeDocx() {
  const cell = (text) =>
    new TableCell({
      children: [new Paragraph({ children: [new TextRun(text)] })],
      width: { size: 30, type: WidthType.PERCENTAGE },
    });

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ children: [cell('Region'), cell('Q1'), cell('Q2')] }),
      new TableRow({ children: [cell('North America'), cell('120'), cell('145')] }),
      new TableRow({ children: [cell('Europe'), cell('98'), cell('110')] }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            text: 'Quarterly Business Review',
            heading: HeadingLevel.HEADING_1,
          }),
          new Paragraph({
            text: 'Revenue Highlights',
            heading: HeadingLevel.HEADING_2,
          }),
          new Paragraph({
            children: [new TextRun('Revenue grew 18 percent year over year.')],
          }),
          new Paragraph({ text: 'North America 22 percent', bullet: { level: 0 } }),
          new Paragraph({ text: 'Europe 9 percent', bullet: { level: 0 } }),
          new Paragraph({ text: 'Outlook', heading: HeadingLevel.HEADING_2 }),
          new Paragraph({
            children: [new TextRun('We expect continued growth in the fourth quarter.')],
          }),
          table,
        ],
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  await fs.writeFile(path.join(outDir, 'sample.docx'), buffer);
}

async function makeXlsx() {
  const workbook = new ExcelJS.Workbook();

  const revenue = workbook.addWorksheet('Revenue');
  revenue.addRow(['Region', 'Q1', 'Q2', 'Q3']);
  revenue.addRow(['North America', 120, 145, 168]);
  revenue.addRow(['Europe', 98, 110, 121]);
  revenue.addRow(['Asia Pacific', 74, 86, 95]);

  const headcount = workbook.addWorksheet('Headcount');
  headcount.addRow(['Team', 'Plan', 'Actual']);
  headcount.addRow(['Engineering', 42, 39]);
  headcount.addRow(['Sales', 28, 31]);

  const buffer = await workbook.xlsx.writeBuffer();
  await fs.writeFile(path.join(outDir, 'sample.xlsx'), Buffer.from(buffer));
}

async function makePptx() {
  const deck = new pptxgen();

  const title = deck.addSlide();
  title.addText('Quarterly Business Review', {
    x: 0.6,
    y: 2.2,
    w: 8.8,
    h: 1,
    fontSize: 34,
    bold: true,
    align: 'center',
  });
  title.addText('Prepared for the board', {
    x: 0.6,
    y: 3.3,
    w: 8.8,
    h: 0.5,
    fontSize: 16,
    align: 'center',
  });

  const bullets = deck.addSlide();
  bullets.addText('Revenue Highlights', {
    x: 0.6,
    y: 0.5,
    w: 8.8,
    h: 0.7,
    fontSize: 28,
    bold: true,
  });
  bullets.addText(
    [
      { text: 'Revenue grew 18 percent year over year', options: { bullet: true } },
      { text: 'Subscription revenue reached 64 percent of total', options: { bullet: true } },
      { text: 'North America grew 22 percent', options: { bullet: true } },
    ],
    { x: 0.8, y: 1.5, w: 8.4, h: 2.5, fontSize: 18 },
  );

  const table = deck.addSlide();
  table.addText('Regional Results', {
    x: 0.6,
    y: 0.5,
    w: 8.8,
    h: 0.7,
    fontSize: 28,
    bold: true,
  });
  table.addTable(
    [
      ['Region', 'Q1', 'Q2'],
      ['North America', '120', '145'],
      ['Europe', '98', '110'],
    ],
    { x: 0.8, y: 1.6, w: 8.4, fontSize: 16, border: { pt: 1, color: 'CCCCCC' } },
  );

  const buffer = await deck.write('nodebuffer');
  await fs.writeFile(path.join(outDir, 'sample.pptx'), buffer);
}

function makeCsv() {
  return fs.writeFile(
    path.join(outDir, 'sample.csv'),
    ['region,q1,q2,q3', 'north america,120,145,168', 'europe,98,110,121', 'asia pacific,74,86,95', ''].join('\n'),
    'utf8',
  );
}

function makeTxt() {
  return fs.writeFile(
    path.join(outDir, 'sample.txt'),
    [
      'SlideForge converts documents into presentations.',
      'Revenue grew 18 percent year over year.',
      'Subscription revenue reached 64 percent of total.',
      'North America grew 22 percent in the third quarter.',
      'We expect continued growth in the fourth quarter.',
      '',
    ].join('\n'),
    'utf8',
  );
}

function makePng() {
  const bytes = renderTextPng(['SLIDE FORGE', 'REPORT']);
  return fs.writeFile(path.join(outDir, 'sample.png'), bytes);
}

await fs.mkdir(outDir, { recursive: true });
await Promise.all([
  makePdf(),
  makeDocx(),
  makeXlsx(),
  makeCsv(),
  makePptx(),
  makeTxt(),
  makePng(),
]);

const entries = await fs.readdir(outDir);
console.log(`Fixtures written to ${path.relative(process.cwd(), outDir)}:`);
for (const name of entries.sort()) {
  const { size } = await fs.stat(path.join(outDir, name));
  console.log(`  ${name.padEnd(14)} ${String(size).padStart(8)} bytes`);
}
