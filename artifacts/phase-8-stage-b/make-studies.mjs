// Static, original Stage B review illustrations. No application imports or runtime changes.
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../client/package.json', import.meta.url));
const { chromium } = require('playwright');
const folder = new URL('./', import.meta.url);
const states = ['Cover', 'Divider', 'Evidence', 'Close'];
const copy = ['Making room', 'for repair'];
const measure = ['62%', 'first-visit repairs'];
const weekly = [38, 45, 54, 62];
const phase = 'What changed';
const close = 'Expand the pilot';
const wire = '#738091';
const serif = 'Georgia';
const sans = 'Arial';
const mono = 'Consolas';
const escape = (text) => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const box = (x,y,w,h,fill,stroke='none',r=0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
const line = (x1,y1,x2,y2,color,width=1) => `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const text = (x,y,s,n,c,options={}) => `<text x="${x}" y="${y}" fill="${c}" font-family="${options.font || sans}" font-weight="${options.weight || 400}" font-size="${n}" letter-spacing="${options.tracking ?? 0}" text-anchor="${options.align || 'start'}">${escape(s)}</text>`;
const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const path = (d,fill='none',stroke='none',width=1) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
function label(x,y,s,color,align) { return text(x,y,s,6,color,{font:mono,tracking:.75,align}); }
function title(x,y,lines,size,color,font=sans,weight=700) {
  return lines.map((s,i)=>text(x,y+i*size*1.02,s,size,color,{font,weight,tracking:-.7})).join('');
}
function specimen(x,y,w,h,ink,surface){ // Fictional native-shape-friendly line illustration of a repair lamp.
  return `<g transform="translate(${x},${y}) scale(${w/100},${h/100})">${box(0,0,100,100,surface)}
    ${dot(69,30,22,ink)}${path('M17 37 L45 10 L65 30 L49 50 Z',surface,ink,1.2)}
    ${path('M25 84 H75 M47 84 L57 72 L48 50 L54 44', 'none',ink,2)}
    ${line(10,91,90,91,ink,.4)}${path('M18 25h7m-3.5-3.5v7 M83 71h9m-4.5-4.5v9','none',ink,.6)}</g>`;
}
function bars(x,y,values,width,color,accent,muted) {
  return `${line(x,y,x+width,y,muted,.7)}${values.map((v,i)=>{
    const dx=width/values.length;
    return box(x+dx*(i+.2),y-v,dx*.53,v,i===values.length-1?accent:color) +
      text(x+dx*(i+.45),y+11,`W${i+1}`,6,muted,{align:'middle'});
  }).join('')}`;
}
function weeklyBars(x,y,width,color,accent,muted) {
  return bars(x,y,weekly.map(value=>value*.72),width,color,accent,muted);
}
function weeklyLine(x,y,width,color) {
  const points=weekly.map((value,i)=>[x+(i*width)/3,y-value*.9]);
  return path(`M${points.map(point=>point.join(' ')).join(' L')}`,'none',color,2)+dot(...points.at(-1),3,color);
}

const themes = [
  {name:'Boardroom', fonts:'Manrope / Inter → Arial', structure:'Docket · decision register', colors:['#F5F4F0','#162334','#385B90','#536172'], draw(p,d){
    const [bg,ink,a,m]=p;
    if(d===0) return label(22,22,'OPERATING COMMITTEE / 04',m)+line(22,32,298,32,ink,.8)+title(22,77,copy,27,ink)+line(211,43,211,146,a,.8)+label(224,58,'DECISION BRIEF',a)+text(224,79,'Service pilot',9,ink)+label(22,157,'MUNICIPAL OPERATIONS • Q3',m);
    if(d===1) return box(0,0,112,180,ink)+text(22,111,'02',53,bg,{weight:700})+title(134,88,[phase],24,ink)+label(135,110,'OPERATING EVIDENCE',m);
    if(d===2) return label(20,22,'DECISION EVIDENCE',a)+title(20,52,['More repairs on site'],18,ink)+text(20,105,measure[0],35,a,{weight:700})+text(21,122,measure[1],9,ink)+line(130,65,130,150,m,.5)+weeklyBars(148,135,146,m,a,ink)+label(22,157,'PILOT LOG / WEEKS 1–4',m);
    return title(20,47,[close],26,ink)+['Decision     | Add two sites','Owner        | Service operations','Review       | Next committee'].map((s,i)=>line(22,69+i*24,297,69+i*24,m,.5)+text(22,84+i*24,s,11,ink)).join('');
  }},
  {name:'Obsidian Systems', fonts:'Space Grotesk / IBM Plex Sans + Mono', structure:'Schematic · specification rail',colors:['#101522','#EEF4FA','#7DE3C7','#AAB6CD'], draw(p,d){
    const [bg,ink,a,m]=p;
    const network=(dx,dy)=>`<g transform="translate(${dx},${dy})">${box(0,0,139,100,'#172337','#354762',4)}${path('M17 50 H56 V24 H111 M56 50 V76 H111','none',m,1.3)}${[[17,50],[56,50],[111,24],[111,76]].map(([x,y],i)=>dot(x,y,i===1?6:3,i===1?a:m)).join('')}${label(9,92,'REPAIR SYSTEM / NODE MAP',a)}</g>`;
    if(d===0) return label(20,22,'SYS / 04',a)+title(18,69,copy,22,ink)+network(166,45)+label(20,154,'SERVICE ARCHITECTURE',m);
    if(d===1) return box(20,31,280,119,'none',m,4)+box(36,46,31,15,a)+label(44,56,'L02',bg)+title(36,108,[phase],34,ink)+line(35,120,281,120,a);
    if(d===2) return label(20,23,'CORE TELEMETRY',a)+title(20,55,['Field resolution'],20,ink)+text(20,114,measure[0],38,a,{weight:700})+text(21,131,measure[1],10,ink)+path('M140 125 H293 M140 101 H293 M140 77 H293','none','#45536D',.6)+weeklyLine(140,127,153,a)+label(140,146,'WK 01 → 04',m);
    return title(19,49,[close],23,ink)+network(21,63)+line(180,73,180,147,m,.6)+label(194,82,'NEXT GATE',a)+text(194,106,'Two additional sites',10,ink)+text(194,121,'Verify capacity',9,m);
  }},
  {name:'Venture', fonts:'Manrope / Inter → Arial', structure:'Thesis · proof · ask', colors:['#F6F9FF','#17214B','#2446C2','#DDF785'], draw(p,d){
    const [bg,ink,a,h]=p;
    if(d===0) return box(184,0,136,180,a)+title(20,61,copy,24,ink)+label(21,143,'THE PILOT / 01',a)+dot(250,87,53,h)+text(250,100,measure[0],38,ink,{align:'middle',weight:700})+text(250,118,'first visits',9,ink,{align:'middle'});
    if(d===1) return box(0,0,320,180,h)+title(16,88,['What','changed?'],41,ink)+line(229,26,229,156,ink,1)+label(244,82,'PROOF',ink);
    if(d===2) return title(20,45,['Repairs that stick'],26,ink)+text(20,123,measure[0],59,a,{weight:700})+text(21,140,measure[1],10,ink)+line(158,64,158,148,ink,.7)+weeklyLine(173,135,122,a)+label(176,151,'PILOT RATE  /  WK 1–4',ink);
    return box(0,0,320,180,a)+label(23,23,'THE ASK',bg)+title(23,68,[close],30,bg)+text(26,139,'2 sites',42,h,{weight:700})+text(179,125,'Next quarter',14,bg)+line(180,137,292,137,h,1.4);
  }},
  {name:'Dispatch', fonts:'Source Serif 4 / Inter → Georgia / Arial', structure:'Masthead · asymmetric spread', colors:['#F9F5EB','#242220','#943C29','#5E5B56'], draw(p,d){
    const [bg,ink,a,m]=p;
    if(d===0) return label(20,20,'DISPATCH / SERVICE DESIGN',a)+line(20,27,300,27,m,.5)+title(20,68,copy,34,ink,serif,400)+specimen(181,81,119,76,a,'#DFCCB9')+text(19,126,'A four-week field study',9,m)+label(22,162,'FIELD NOTES / 01',m);
    if(d===1) return specimen(18,18,106,144,'#A2593E','#E3D3BD')+label(138,47,'THE SECOND CHAPTER',a)+title(138,91,['What','changed'],29,ink,serif,400)+line(139,132,296,132,m,.6);
    if(d===2) return label(20,21,'FIGURE 01 / THE FIELD STUDY',a)+title(20,53,['Getting it right','the first time'],21,ink,serif,400)+text(21,113,measure[0],34,a,{font:serif})+text(22,130,measure[1],8,m)+weeklyBars(147,123,154,m,a,ink)+line(147,144,301,144,m,.5)+text(148,155,'Rates from the pilot service log.',7,m);
    return label(22,25,'THE LAST WORD',a)+title(22,78,[close],31,ink,serif,400)+line(22,94,249,94,a,1)+text(22,116,'Where should the next two sites be?',12,m)+label(272,157,'04 / END',m);
  }},
  {name:'Data Intelligence', fonts:'IBM Plex Sans / Mono → Arial / Consolas',structure:'Evidence first · ledgers',colors:['#F4F8F7','#102A31','#007969','#A03E35'], draw(p,d){
    const [bg,ink,a]=p;
    if(d===0) return label(21,20,'SERVICE MONITOR / PERIOD 04',ink)+title(21,58,[copy.join(' ')],25,ink)+line(21,79,300,79,a,1)+text(23,126,measure[0],39,a,{font:mono})+text(120,105,measure[1],12,ink)+label(120,126,'WEEK 04 / PILOT',ink)+line(21,146,300,146,ink,.5);
    if(d===1) return box(0,135,320,45,'#DCEFEA')+label(22,24,'02 / OUTCOMES',a)+title(22,84,[phase],34,ink)+label(22,159,'MEASURE: SHARE OF FIRST VISITS',a);
    if(d===2) return label(20,21,'FIRST-VISIT REPAIR RATE / %',a)+title(20,49,['The rate reached 62%'],21,ink)+path('M44 130H298M44 112H298M44 94H298M44 76H298','none','#C0D4CF',.6)+weeklyBars(44,130,253,'#82ACAA',a,ink)+[0,25,50,75].map((v,i)=>text(35,132-i*18,String(v),7,ink,{font:mono,align:'end'})).join('')+text(265,82,'62%',9,a,{font:mono,weight:700})+label(20,160,'PILOT LOG • SAME COHORT',ink);
    return title(20,47,[close],24,ink)+['Signal                 Rate','First-visit repairs     62%','Next test              2 sites'].map((s,i)=>line(20,67+i*27,297,67+i*27,a,.55)+text(21,85+i*27,s,11,ink,{font:mono})).join('');
  }},
  {name:'Studio Pop',fonts:'Space Grotesk / Inter → Arial',structure:'Poster · specimens · cases',colors:['#F9F2DE','#141026','#CAA0F4','#D9F46A','#FF805C'],draw(p,d){
    const [bg,ink,a,h,s]=p;
    if(d===0) return box(164,15,135,149,a)+title(16,75,['MAKING','ROOM FOR','REPAIR'],32,ink)+`<g transform="rotate(9 236 93)">${specimen(189,52,95,83,ink,h)}</g>`+dot(284,144,14,s)+label(20,160,'STUDIO STUDY  /  01',ink);
    if(d===1) return box(0,0,320,180,h)+path('M206 0 H320 V180 H206 Q245 160 206 140 Q245 120 206 100 Q245 80 206 60 Q245 40 206 20 Q245 10 206 0Z',a)+title(18,75,['WHAT','CHANGED'],36,ink)+label(20,145,'WORK IN PROGRESS',ink);
    if(d===2) return box(18,19,104,141,a)+text(28,109,measure[0],40,ink,{weight:700})+text(28,129,'first-visit repairs',8,ink)+title(139,49,['Field results'],20,ink)+weeklyBars(142,131,148,'#82748C', '#6C4096',ink)+label(141,153,'REPAIR LOG / 04',ink);
    return box(0,0,320,180,a)+specimen(24,19,102,137,ink,h)+title(144,81,['EXPAND','THE PILOT'],25,ink)+dot(275,127,15,s)+label(145,141,'NEXT: 2 SITES',ink);
  }},
  {name:'Research Folio',fonts:'Source Serif 4 / Noto Sans → Georgia / Arial',structure:'Study question · figure · limits',colors:['#FFFDF7','#222C34','#2D5B80','#526575'],draw(p,d){
    const [bg,ink,a,m]=p;
    if(d===0) return label(19,23,'RESEARCH FOLIO  /  STUDY 04',a)+line(20,30,300,30,m,.7)+title(20,75,copy,29,ink,serif,400)+box(210,49,90,77,'#E8EFF4')+text(220,68,'Study question',9,a,{weight:700})+text(220,88,'Four-week pilot',8,ink)+text(220,104,'Service records',8,ink)+label(21,156,'OPERATIONS / METHODS AND FINDINGS',m);
    if(d===1) return box(0,0,96,180,'#E8EFF4')+text(18,86,'02',45,a,{font:serif})+title(116,84,[phase],25,ink,serif,400)+label(116,111,'FINDINGS / REPAIR LOG',m);
    if(d===2) return title(20,38,['First-visit repair rate'],21,ink,serif,400)+label(21,55,'FIG 01 / OBSERVED OUTCOMES',a)+weeklyBars(24,133,179,'#67889F',a,ink)+line(213,64,213,143,m,.7)+text(224,96,measure[0],24,a,{font:serif})+text(225,112,'week 4',9,ink)+label(22,158,'SOURCE / PILOT SERVICE RECORDS',m);
    return title(20,51,[close],28,ink,serif,400)+line(20,63,299,63,a,1)+[['FINDING','62% first visits'],['LIMIT','One pilot cohort'],['NEXT','Repeat in two sites']].map(([head,s],i)=>label(22+i*94,83,head,a)+text(22+i*94,104,s,9,ink)).join('');
  }},
  {name:'Cinematic',fonts:'Space Grotesk / Manrope → Arial',structure:'Reveal · intertitle · proof',colors:['#10100F','#F9EFE0','#E9A15F','#B8ADA0'],draw(p,d){
    const [bg,ink,a,m]=p;
    if(d===0) return path('M0 144 Q159 104 320 133 L320 180H0Z','#261D17')+dot(160,114,46,'#3D2C20')+path('M123 122 L166 82 L198 100 L181 128Z','#B97038')+path('M158 151 L175 139 L173 121 L163 111','none',a,2)+text(160,48,copy.join(' '),25,ink,{align:'middle',weight:700})+label(160,165,'ACT 01  /  THE PILOT',m,'middle');
    if(d===1) return text(160,99,phase,33,ink,{align:'middle',weight:700})+line(143,112,177,112,a,1)+label(160,66,'ACT 02',m,'middle');
    if(d===2) return text(160,107,measure[0],71,ink,{align:'middle',weight:700})+text(160,127,measure[1],13,m,{align:'middle'})+line(135,144,185,144,a,1)+label(160,161,'WEEK FOUR  /  PILOT LOG',m,'middle');
    return path('M155 180 Q217 62 320 57V180Z','#30241B')+path('M237 151v-28l-14-15 23-16 23 12-13 19h-19','none',a,1.4)+title(23,75,['Expand','the pilot'],37,ink)+label(25,144,'NEXT ACT / TWO SITES',m);
  }},
  {name:'Swiss Grid',fonts:'Inter / IBM Plex Mono → Arial / Consolas',structure:'Asymmetric grid · single accent',colors:['#FAFAF7','#151515','#C52223','#545454'],draw(p,d){
    const [bg,ink,a,m]=p;
    if(d===0) return Array.from({length:7},(_,i)=>line(170+i*21,17,170+i*21,148,'#D6D5D1',.5)).join('')+Array.from({length:6},(_,i)=>line(170,17+i*26,296,17+i*26,'#D6D5D1',.5)).join('')+dot(255,43,12,a)+title(22,75,copy,34,ink)+label(23,146,'MODULE 01 / SERVICE DESIGN',m);
    if(d===1) return text(19,132,'02',88,a,{weight:700})+line(141,30,297,30,ink,.8)+title(143,56,[phase],22,ink)+label(144,145,'EVIDENCE',m);
    if(d===2) return label(21,22,'MEASURE 01',a)+title(21,46,['First-visit repair rate'],22,ink)+weeklyBars(23,130,191,'#777775',a,ink)+line(226,63,226,146,ink,.7)+text(238,105,measure[0],25,ink,{weight:700})+label(240,125,'WK 04',m)+label(22,156,'PILOT LOG / 04',m);
    return box(0,0,28,180,a)+title(48,91,[close],34,ink)+line(50,104,287,104,ink,.7)+label(51,126,'01 / ADD TWO SERVICE SITES',ink);
  }},
  {name:'Atelier',fonts:'Bodoni Moda / Inter → Georgia / Arial',structure:'Specimen plate · diptych',colors:['#F5EEE4','#2E231E','#785337','#5F544D'],draw(p,d){
    const [bg,ink,a,m]=p;
    if(d===0) return label(23,23,'THE REPAIR COLLECTION',m)+title(21,75,copy,25,ink,serif,400)+specimen(185,26,106,128,'#816048','#E0CEBB')+label(23,153,'STUDY  /  01',m);
    if(d===1) return specimen(30,27,71,125,a,'#E5D2BF')+line(121,40,293,40,a,.7)+title(120,91,[phase],25,ink,serif,400)+label(121,118,'FIELD COLLECTION / 02',m);
    if(d===2) return label(22,22,'PILOT / FIELD OBSERVATIONS',m)+title(23,54,['Care in practice'],24,ink,serif,400)+line(23,70,297,70,a,.5)+text(25,123,measure[0],42,ink,{font:serif})+text(151,103,measure[1],12,m)+label(151,123,'WEEK 04  /  SERVICE RECORDS',m)+line(23,140,297,140,a,.5);
    return specimen(230,25,62,130,a,'#E0CDB9')+label(25,43,'AN INVITATION',m)+title(25,88,['Expand the','pilot'],29,ink,serif,400)+label(25,142,'THE NEXT TWO LOCATIONS',m);
  }},
  {name:'Campaign Signal',fonts:'Manrope / IBM Plex Sans → Arial',structure:'Creative / channel / experiment',colors:['#FFFAF5','#241C35','#B94537','#3556AA','#F5D5BF'],draw(p,d){
    const [bg,ink,a,b,h]=p;
    if(d===0) return box(0,112,320,68,h)+title(20,62,copy,28,ink)+label(20,150,'THE SERVICE CAMPAIGN',a)+specimen(206,25,94,106,b,'#ECEDF8');
    if(d===1) return box(0,0,320,43,ink)+label(20,27,'01 LAUNCH    /    02 LEARN    /    03 TEST','#FFFFFF')+title(20,98,[phase],35,ink)+line(20,111,297,111,a,1.4)+label(21,144,'MESSAGE / CHANNEL / EFFECT',b);
    if(d===2) return label(21,21,'CHANNEL READOUT / WEEK 04',b)+title(20,51,['Repairs on the first visit'],22,ink)+box(201,66,96,82,h)+text(213,110,measure[0],34,ink,{weight:700})+text(215,129,'overall repair rate',8,ink)+[['Local',71],['Email',62],['Social',53]].map(([s,v],i)=>text(21,84+i*22,s,8,ink)+box(64,76+i*22,v*1.35,9,i===0?a:b)+text(69+v*1.35,84+i*22,`${v}%`,7,ink)).join('')+label(21,156,'PILOT LOG / SOURCE CHANNEL',ink);
    return box(0,118,320,62,ink)+title(21,68,[close],30,ink)+label(22,92,'NEXT EXPERIMENT',a)+label(22,154,'CREATIVE / OWNER',bg)+label(130,154,'CHANNEL / 2 SITES',bg)+label(240,154,'REVIEW / Q4',bg);
  }},
];

const frame = (inner,p) => `<svg role="img" viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg">${box(0,0,320,180,p[0])}${inner}</svg>`;
const head = '<span>SLIDEFORGE / PHASE 8B / DESIGN RESEARCH</span>';
const style = `*{box-sizing:border-box}body{margin:0;background:#e9ebe6;color:#17241d;padding:30px;font:15px Arial}
header{margin:0 0 26px}header span{font:11px Consolas;letter-spacing:1.6px}h1{font-weight:650;margin:8px 0;font-size:40px}
p{margin:6px 0;color:#34473d}section{margin:18px 0;padding:16px 18px;background:#f7f8f1;border:1px solid #c7ccc2;border-radius:10px}
h2{font-size:20px;margin:0}small{font:12px Consolas;color:#4a5d51}header>.key{font:13px Arial}
.tag{float:right;font:12px Consolas;color:#355648}.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:10px}figure{margin:0}
svg{width:100%;display:block;border:1px solid #c5c9c4}figcaption{font:11px Consolas;margin-top:6px;text-transform:uppercase}
.swatches{display:flex;gap:7px;flex-wrap:wrap}.swatches b{font:11px Consolas;border:1px solid #c5c9c4;background:white;padding:4px}
.swatches i{display:inline-block;width:16px;height:16px;vertical-align:middle;margin-right:5px}
.specimens{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.specimens section{margin:0}
.diagram{background:#f4f4ed}.studies{grid-template-columns:repeat(3,minmax(0,1fr))}
.silhouettes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.silhouettes section{margin:0}.silhouettes .tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
.silhouettes svg{filter:grayscale(1)}`;

function comparison(list, name) {
  return `<header>${head}<h1>${name}</h1><p>Same fictional brief. Each row studies four different slide purposes using a distinct composition system.</p><p class="key">Original research plates · static samples only · no reference artwork included.</p></header>${list.map(theme=>
    `<section><div class="tag">${escape(theme.structure)}</div><h2>${theme.name}</h2><small>${escape(theme.fonts)}</small><div class="tiles">${states.map((state,index)=>
      `<figure>${frame(theme.draw(theme.colors,index),theme.colors)}<figcaption>${state}</figcaption></figure>`).join('')}</div></section>`).join('')}`;
}

const plates = [
  ['Bleed with safe type field', 'Keep the full-bleed image separate from the headline; a solid side is the no-contrast fallback.',
    box(16,14,288,152,'#C9D8CC')+box(16,14,125,152,'#17372E')+title(30,65,['Headline','zone'],19,'#FFFFFF')+dot(230,93,38,'#557569')+label(30,141,'CITATION BAND','#fff')],
  ['Asymmetric editorial grid', 'An uneven 5/7 span lets the article, caption and crop sit on different baselines without collisions.',
    Array.from({length:11},(_,i)=>line(18+26*i,14,18+26*i,162,'#CAD2C7',.7)).join('')+
    box(20,34,104,88,'#E2D2B9')+box(133,55,159,74,'#C9D8CC')+label(27,60,'5 COL / LEAD','#253E36')+label(145,80,'7 COL / FIGURE','#253E36')+label(145,147,'CAPTION  /  SOURCE','#253E36')],
  ['Decision and evidence', 'A narrow interpretation rail leaves room for native plots and correctly aligned unit labels.',
    box(16,16,90,148,'#D6E2D8')+label(27,45,'WHAT / WHY','#253E36')+bars(123,130,[24,31,45,61],163,'#9DA89D','#255849','#385744')+label(124,155,'SAME UNIT AND PERIOD','#253E36')],
  ['Before / after', 'Use matching crops, unit, baseline and time window; the contrast has two explicitly named states.',
    box(17,37,135,106,'#DBD1C8')+box(167,37,136,106,'#C9D8CC')+label(29,60,'BEFORE / WEEK 01','#253E36')+label(179,60,'AFTER / WEEK 04','#253E36')+line(158,31,158,151,wire,.7)+text(72,110,'38%',22,'#253E36')+text(220,110,'62%',22,'#253E36')],
  ['Roadmap and process', 'Dates and lanes occupy fixed slots; relationships are separate editable connectors, never inferred from shape positions.',
    [56,91,126].map(y=>line(77,y,298,y,wire,.6)).join('')+[105,168,230,286].map((x,i)=>label(x,36,`W${i+1}`,'#253E36')).join('')+
    box(88,51,82,10,'#637C70')+box(157,85,71,10,'#637C70')+box(205,121,85,10,'#637C70')+
    ['PLAN','TEST','DECIDE'].map((v,i)=>label(20,59+i*35,v,'#253E36')).join('')],
  ['Matrix and branching diagram', 'Use fixed quadrant labels for a matrix, and typed nodes and edges for a workflow or org chart.',
    box(19,40,107,92,'none',wire)+line(72,40,72,132,wire)+line(19,86,126,86,wire)+label(27,57,'A','#253E36')+label(81,57,'B','#253E36')+
    label(27,104,'C','#253E36')+label(81,104,'D','#253E36')+path('M225 61V83H177V107 M225 83H277V107','none',wire,1.2)+
    [[203,42],[156,107],[256,107]].map(([x,y])=>box(x,y,43,22,'#C9D8CC',wire,2)).join('')],
];

const outputs = new Map([
  ['comparison-01',comparison(themes.slice(0,4),'Theme studies / 01')],
  ['comparison-02',comparison(themes.slice(4,8),'Theme studies / 02')],
  ['comparison-03',comparison(themes.slice(8),'Theme studies / 03')],
  ['grayscale-comparison',`<header>${head}<h1>Composition without color</h1><p>Same fictional brief: cover and evidence only. These are the same plates with color removed.</p></header><div class="silhouettes">${themes.map(theme=>`<section><h2>${theme.name}</h2><div class="tiles">${[0,2].map(index=>`<figure>${frame(theme.draw(theme.colors,index),theme.colors)}<figcaption>${states[index]}</figcaption></figure>`).join('')}</div></section>`).join('')}</div>`],
  ['composition-studies',`<header>${head}<h1>Annotated composition studies</h1><p>Reusable layout patterns, independent of the theme and semantic slide type.</p></header><div class="specimens">${plates.map(([name,desc,svg])=>`<section><h2>${escape(name)}</h2><p>${escape(desc)}</p>${frame(svg,['#F0F1E9'])}</section>`).join('')}</div>`],
  ['type-and-palette',`<header>${head}<h1>Type and palette studies</h1><p>Proposed tokens with locally available Office fallback specimens. Exact source type values are not implied.</p></header><div class="specimens">${themes.map(t=>`<section><h2>${t.name}</h2><p>${escape(t.fonts)}</p><p style="font:27px ${t.name.match(/Atelier|Dispatch|Folio/)?serif:sans};color:${t.colors[1]==='#EEF4FA'||t.colors[1]==='#F9EFE0'?'#252525':t.colors[1]}">Aa 62% / Practice</p><div class="swatches">${t.colors.map(c=>`<b><i style="background:${c}"></i>${c}</b>`).join('')}</div></section>`).join('')}</div>`],
]);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 700 }, deviceScaleFactor: 1 });
  for (const [name, content] of outputs) {
    const document = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escape(name)} | SlideForge Stage B research</title><style>${style}</style><body>${content}</body></html>`;
    await writeFile(new URL(`${name}.html`, folder), document);
    await page.setContent(document);
    const clipped = await page.locator('svg text').evaluateAll((nodes)=>nodes.flatMap((node)=>{
      const box=node.getBoundingClientRect();
      const frame=node.ownerSVGElement.getBoundingClientRect();
      const slack=1;
      return box.left<frame.left-slack || box.right>frame.right+slack ||
        box.top<frame.top-slack || box.bottom>frame.bottom+slack ? [node.textContent] : [];
    }));
    if(clipped.length) throw new Error(`${name}: text exceeds slide: ${clipped.join(', ')}`);
    await page.screenshot({fullPage: true,path: fileURLToPath(new URL(`${name}.png`, folder))});
  }
} finally {
  await browser.close();
}
