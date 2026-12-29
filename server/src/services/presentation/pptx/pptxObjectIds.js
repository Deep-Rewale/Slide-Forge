import JSZip from 'jszip';

// This operates only on slide XML emitted by PptxGenJS 4.0.1. Chart/workbook
// relationship IDs (r:id, r:embed) are a different namespace.
const objectIds = () => /<p:cNvPr id="(\d+)"/g;
const tableFrames = () => /<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g;
const drawingTable = '<a:tbl>';
const objectReferences = () => /<(?:a:(?:stCxn|endCxn)|p:bld(?:P|Dgm|OleChart|Graphic)|p:spTgt)\b[^>]*?\b(?:id|spid)="(\d+)"/g;
export const isSlidePart = (name) => /^ppt\/slides\/slide\d+\.xml$/.test(name);

export function checkSlideObjectIds(xml) {
  const ids = [...xml.matchAll(objectIds())].map(([, id]) => Number(id));
  const unique = new Set(ids);
  const errors = [];
  if (unique.size !== ids.length) errors.push('duplicate native object IDs');
  if (ids.some((id) => id < 1 || id > 4294967295)) errors.push('invalid native object ID');
  if ([...xml.matchAll(objectReferences())].some(([, id]) => !unique.has(Number(id)))) {
    errors.push('unresolved native object reference');
  }
  return errors;
}

export function repairTableObjectIds(xml) {
  const withoutTables = xml.replace(tableFrames(), (frame) => frame.includes(drawingTable) ? '' : frame);
  const used = new Set([...withoutTables.matchAll(objectIds())].map(([, id]) => Number(id)));
  const referenced = new Set([...xml.matchAll(objectReferences())].map(([, id]) => Number(id)));
  let next = Math.max(1, ...[...xml.matchAll(objectIds())].map(([, id]) => Number(id))) + 1;
  const repaired = xml.replace(tableFrames(), (frame) => {
    if (!frame.includes(drawingTable)) return frame;
    return frame.replace(objectIds(), (tag, value) => {
      const id = Number(value);
      if (!used.has(id)) {
        used.add(id);
        return tag;
      }
      if (referenced.has(id)) throw new Error('Cannot repair an ambiguous native reference to a duplicate object ID.');
      return `<p:cNvPr id="${next++}"`;
    });
  });
  const errors = checkSlideObjectIds(repaired);
  if (errors.length) throw new Error(errors.join('; '));
  return repaired;
}

export async function repairPackageObjectIds(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  let changed = false;
  for (const name of Object.keys(zip.files).filter(isSlidePart)) {
    const xml = await zip.file(name).async('string');
    const repaired = repairTableObjectIds(xml);
    if (xml !== repaired) {
      zip.file(name, repaired);
      changed = true;
    }
  }
  return changed ? zip.generateAsync({ type: 'nodebuffer' }) : buffer;
}
