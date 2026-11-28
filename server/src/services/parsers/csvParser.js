/**
 * CSV parser — hand-written, no dependency.
 *
 * Implements the RFC 4180 rules that matter in practice: quoted fields,
 * escaped quotes ("") inside them, embedded commas/newlines, and CRLF or LF
 * endings. The delimiter is sniffed from the header line so semicolon- and
 * tab-separated exports parse correctly too.
 *
 * Output: one table (header + data rows) plus one text block per data row,
 * each anchored to its 1-based row number in the source file.
 */
import fsp from 'node:fs/promises';
import { EXTRACTION_LIMITS } from '../../config/constants.js';
import { src } from '../sourceReferenceService.js';
import { cleanText, clampText } from './helpers.js';

const CANDIDATE_DELIMITERS = [',', ';', '\t', '|'];

/** Split CSV text into rows of cells, stopping once `maxRows` is reached. */
export function parseDelimited(text, delimiter, maxRows = Number.POSITIVE_INFINITY) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  const pushRow = () => {
    row.push(field);
    rows.push(row);
    row = [];
    field = '';
  };

  for (let i = 0; i < text.length; i += 1) {
    if (rows.length >= maxRows) break;

    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      pushRow();
    } else if (char === '\r') {
      // Handled by the following \n; a lone CR still ends the row.
      if (text[i + 1] !== '\n') pushRow();
    } else {
      field += char;
    }
  }

  if (rows.length < maxRows && (field !== '' || row.length > 0)) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

/** Pick the delimiter that yields the most columns on the first line. */
function sniffDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  let best = ',';
  let bestCount = 0;
  for (const candidate of CANDIDATE_DELIMITERS) {
    // Count only occurrences outside quotes.
    let count = 0;
    let inQuotes = false;
    for (const char of firstLine) {
      if (char === '"') inQuotes = !inQuotes;
      else if (!inQuotes && char === candidate) count += 1;
    }
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

export default {
  id: 'csv',

  async parse({ filePath, fileName }) {
    const raw = await fsp.readFile(filePath, 'utf8');
    const delimiter = sniffDelimiter(raw);
    // Bound the parse: header plus at most maxTableRows data rows.
    const maxRows = EXTRACTION_LIMITS.maxTableRows + 1;
    const parsed = parseDelimited(raw, delimiter, maxRows);
    const truncated = parsed.length >= maxRows;

    const textBlocks = [];
    let table = null;

    if (parsed.length > 0) {
      const header = parsed[0].map((cell) => clampText(cleanText(cell), 200));

      // Blank lines carry no data; keep the original row number on each
      // surviving row so source references stay accurate.
      const dataRows = [];
      for (let index = 1; index < parsed.length; index += 1) {
        const cells = parsed[index];
        if (!cells.some((cell) => cell.trim() !== '')) continue;
        dataRows.push({ cells, rowNumber: index + 1 });
      }

      let columnCount = 0;
      for (const row of parsed) if (row.length > columnCount) columnCount = row.length;
      columnCount = Math.min(columnCount, EXTRACTION_LIMITS.maxTableCols);

      table = {
        name: fileName,
        header: header.slice(0, columnCount),
        rows: dataRows.map(({ cells }) =>
          Array.from({ length: columnCount }, (_, col) => clampText(cleanText(cells[col] ?? ''), 500)),
        ),
        rowCount: dataRows.length + 1,
        columnCount,
        source: src.csv(1),
      };

      for (const { cells, rowNumber } of dataRows) {
        const text = cleanText(cells.filter((cell) => cell.trim() !== '').join(' '));
        if (!text) continue;
        textBlocks.push({
          type: 'paragraph',
          text: clampText(text),
          source: src.csv(rowNumber),
        });
      }
    }

    return {
      metadata: {
        rowCount: table ? table.rowCount : 0,
        columnCount: table ? table.columnCount : 0,
        delimiter,
        hasHeaderRow: parsed.length > 0,
        truncated,
      },
      textBlocks,
      sections: [],
      tables: table ? [table] : [],
      images: [],
      sheets: [],
    };
  },
};
