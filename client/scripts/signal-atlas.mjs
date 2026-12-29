// Original specimen graphics for the SlideForge Signal scenes.
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const output = resolve(process.argv[2] ?? '.');
const ink = '#161935', indigo = '#3f40a8', lilac = '#d8dcff', acid = '#dafa64', paper = '#f5f6ff', muted = '#58617e';
const rect = (x, y, w, h, color, radius = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${color}"/>`;
const copy = (x, y, value, size = 14, color = ink, weight = 500) => `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}">${value}</text>`;
const tag = (x, y, text, color = indigo) => `<text x="${x}" y="${y}" fill="${color}" font-family="monospace" font-size="11" letter-spacing="1.2">${text}</text>`;
const rule = (x, y, w, color = '#c4cbe3') => rect(x, y, w, 1, color);
const lines = (x, y, w, count) => Array.from({ length: count }, (_, i) => rule(x, y + i * 9, w - (i % 4) * 19)).join('');
const regions = ['North', 'East', 'South', 'West'];
const scores = [48, 62, 71, 84];

function landscape(x, y, w, h) {
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">
    <rect width="320" height="150" fill="#a4adf3"/><circle cx="243" cy="48" r="27" fill="${acid}"/>
    <path d="M0 106 69 39 125 83 189 53 261 111 320 79v71H0z" fill="#626ac2"/>
    <path d="M0 115 108 74 151 114 223 82 320 118v32H0z" fill="#363a86"/>
    <path d="m0 137 66-22 70 20 62-9 122 12v12H0z" fill="#222544"/>
    <path d="M13 13h30m-30 0v16m294-16h-30m30 0v16" stroke="${paper}" stroke-width="1" fill="none"/></svg>`;
}

function table(x, y, w, row) {
  const cells = [x + 9, x + w * .39, x + w * .62, x + w * .82];
  return rect(x, y, w, row, indigo) + ['Region', 'Oct', 'Nov', 'Q4'].map((t,i) => copy(cells[i], y + row * .67, t, 11, paper)).join('') +
    regions.map((r, i) => {
      const top = y + row * (i + 1);
      return rect(x, top, w, row, i === 3 ? lilac : i % 2 ? '#eaedfc' : paper) +
        (i === 3 ? rect(cells[3] - 6, top, w * .18, row, acid) : '') +
        [r, Math.round(scores[i] * .29), Math.round(scores[i] * .33), scores[i]].map((v, j) => copy(cells[j], top + row * .67, v, 12)).join('') +
        rule(x, top + row, w);
    }).join('');
}

function chart(x, y, w, h, bars = true) {
  return [0, .25, .5, .75, 1].map(p => rule(x, y + h * p, w)).join('') +
    scores.map((value, i) => {
      const left = x + w * (.08 + i * .23);
      const v = h * value / 100;
      return (bars ? rect(left, y + h - v, w * .12, v, i === 3 ? '#a9c738' : '#6065c8', 2) + copy(left, y + h - v - 7, value, 10) : '') +
        copy(left - 2, y + h + 12, regions[i], 9, muted);
    }).join('');
}

const doc = (format, title, content) => rect(0, 0, 360, 464, paper) + rect(0, 0, 360, 8, indigo) + tag(24, 34, format) +
  copy(24, 81, title, 32, ink, 700) + content + rule(24, 429, 312) + tag(24, 448, 'SLIDEFORGE   /   Q4 SAMPLE');
const slide = (number, title, content, background = paper) => rect(0, 0, 384, 216, background) + tag(20, 23, `FIELD NOTES   /   0${number}`) +
  copy(20, 57, title, 25, ink, 700) + content + rule(20, 192, 344) + tag(20, 207, 'QUARTERLY REVIEW', muted);

const artwork = [
  [360,464,doc('PDF  /  FIELD REPORT 04','Quarterly field report',tag(24,115,'OCT—DEC   /   REGIONAL PERFORMANCE') + landscape(24,140,312,133) +
    copy(24,313,'Executive summary',19,ink,700) + copy(24,336,'Four regions contributed. West led at 84 units.',12) + lines(24,358,292,6))],
  [360,464,doc('DOCX  /  WORKING DRAFT','Narrative brief',copy(24,113,'Prepared for regional leadership',15,muted) +
    [0,1,2].map((i)=>tag(24,151+i*86,['01  CONTEXT','02  FINDINGS','03  NEXT QUARTER'][i])+lines(24,170+i*86,298,6)).join(''))],
  [360,464,doc('XLSX  /  REGIONAL SALES','Q4 worksheet',tag(24,114,'SHEET Q4   /   REGIONAL UNITS')+
    table(24,139,312,38)+tag(24,357,'F18  /  WEST  /  84')+lines(24,378,306,4))],
  [360,464,doc('PNG  /  FIGURE 04','West site survey',landscape(24,120,312,220)+tag(24,370,'FIELD IMAGE   /   ILLUSTRATIVE'))],
  [360,464,doc('EXTRACT  /  FIELD REPORT','Executive summary',copy(24,116,'Four regions contributed to the quarter.',14) +
    rect(24,140,312,54,acid,3)+copy(35,171,'West led at 84 units.',23,ink,700)+lines(24,222,304,9)+tag(24,347,'QUARTERLY-REPORT.PDF  /  P.04'))],
  [384,216,rect(0,0,384,216,paper)+tag(22,28,'XLSX  /  EXTRACTED ROWS')+table(22,48,340,24)+tag(22,188,'Q4!F18  /  WEST  /  84')],
  [384,216,landscape(0,0,384,216)],
  [384,216,slide(1,'Quarterly review',landscape(20,74,344,108))],
  [384,216,slide(2,'What moved the quarter?',copy(20,89,'Four regions. One reporting period.',14)+lines(20,112,322,6))],
  [384,216,slide(3,'Q4 regional sales',chart(39,80,304,86))],
  [384,216,slide(4,'Regional data',table(20,68,344,22))],
  [384,216,slide(5,'Inside the West region',landscape(20,73,344,108))],
  [384,216,slide(6,'The next move',rect(20,76,344,50,acid)+copy(30,107,'West reached 84 units.',22,ink,700)+copy(20,155,'Review what drove the result before setting new targets.',12))],
  [384,216,slide(3,'Q4 regional sales',chart(39,80,304,86,false))],
  [384,216,rect(0,0,384,216,'#272c61')+rect(0,0,9,216,acid)+tag(27,29,'SLIDEFORGE    /    01—06',acid)+
    copy(27,95,'Quarterly review',39,paper,700)+rule(27,126,326,'#777cba')+tag(27,156,'EDITABLE POWERPOINT   /   .PPTX',acid)+copy(27,187,'A regional performance brief',13,paper)],
  [384,216,rect(0,0,384,216,'#262a57')+tag(21,28,'PLAN   /   REGIONAL LEADERSHIP',acid)+
    ['Set the context','Show the performance','Close with the next move'].map((t,i)=>rule(21,52+i*45,342,'#646a9d')+tag(23,77+i*45,`0${i+1}`,acid)+copy(61,78+i*45,t,16,paper,650)).join('')],
];

await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 2048, height: 2048 } });
  const tiles = artwork.map(([w,h,content], i) => `<svg x="${i%4*512}" y="${Math.floor(i/4)*512}" width="512" height="512" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${content}</svg>`).join('');
  await page.setContent(`<style>html,body{margin:0;background:${paper};overflow:hidden;font-family:Arial}svg{display:block}</style><svg viewBox="0 0 2048 2048" xmlns="http://www.w3.org/2000/svg">${tiles}</svg>`);
  await page.screenshot({ path:resolve(output,'signal-atlas.jpg'), type:'jpeg',quality:85 });
} finally {
  await browser.close();
}
