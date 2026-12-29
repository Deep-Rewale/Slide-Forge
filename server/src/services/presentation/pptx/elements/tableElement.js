/**
 * Table elements — real, editable PowerPoint tables.
 *
 * Tables are native `<a:tbl>` grids: headers, alignment, column widths,
 * alternating row fills and compact sizing all come from the theme. When a
 * source table is too large for one slide it is summarized instead of
 * becoming unreadable:
 *
 *   rows beyond the cap   → kept as a "… N more rows" summary row + TABLE_TRUNCATED
 *   columns beyond the cap → leading columns only + TABLE_SPLIT
 *
 * Numeric cells are right-aligned so figures line up.
 */
import { charsPerLine, isNumericCell, mix, normalizeText, stripHash, truncate, toNumber } from '../pptxHelpers.js';

/** Column width weight from the longest cell it has to hold. */
function columnWeights(header, rows, columnCount) {
  const weights = [];
  for (let column = 0; column < columnCount; column += 1) {
    let longest = String(header[column] ?? '').length;
    for (const row of rows) {
      longest = Math.max(longest, String(row[column] ?? '').length);
    }
    weights.push(Math.min(42, Math.max(6, longest)));
  }
  return weights;
}

/** Geometry and type size shared with pre-export review. */
export function measureTable({ header = [], rows = [], box, maxRows = 18, maxColumns = 10 }) {
  const columnCount = rows.reduce((count, row) => Math.max(count, row.length), Math.max(header.length, 1));
  const minColumn = 0.65;
  const columns = Math.min(columnCount, maxColumns, Math.max(1, Math.floor(box.w / minColumn)));
  const headerHeight = 0.34;
  // Reserve a row for the summary when any source rows have to be cut.
  const budget = Math.max(1, Math.floor((box.h - headerHeight) / 0.26));
  const rowLimit = Math.min(Math.max(1, maxRows), Math.max(1, budget - 1));
  const fontSize = columns > 7 ? 8.5 : columns > 5 ? 9.5 : 10;
  return { columnCount, columns, minColumn, headerHeight, rowLimit, fontSize };
}

/**
 * Place a table inside `box`.
 *
 * @param {object} slide PptxGenJS slide
 * @param {{ header: string[], rows: string[][], box: object, theme: object,
 *           maxRows?: number, maxColumns?: number, sourceNote?: string,
 *           warn?: (code: string, message: string) => void }} spec
 * @returns {{ rowCount: number, columnCount: number, truncated: boolean,
 *             split: boolean, fontFontSize: number }}
 */
export function addTableElement(slide, spec) {
  const {
    header = [],
    rows = [],
    box,
    theme,
    maxRows = 18,
    maxColumns = 10,
    sourceNote = '',
    warn = () => {},
  } = spec;

  const { columnCount, columns, minColumn, headerHeight, rowLimit, fontSize } =
    measureTable({ header, rows, box, maxRows, maxColumns });
  const split = columnCount > columns;
  const keptColumns = Array.from({ length: columns }, (_, index) => String(header[index] ?? `Column ${index + 1}`));

  if (split) {
    warn(
      'TABLE_SPLIT',
      `Table has ${columnCount} columns; the first ${columns} are shown on the slide and the rest remain in the source file.`,
    );
  }

  const truncated = rows.length > rowLimit;
  const keptRows = rows.slice(0, rowLimit).map((row) =>
    Array.from({ length: columns }, (_, index) => normalizeText(row[index] ?? '').replace(/\n/g, ' ')),
  );
  if (truncated) {
    const omitted = rows.length - rowLimit;
    warn(
      'TABLE_TRUNCATED',
      `Table has ${rowLimit + omitted} rows; ${rowLimit} are shown and ${omitted} more were summarized (the full data stays in the source file).`,
    );
  }

  // A summary row pointing back to the source, when anything was cut.
  const displayRows = keptRows.map((row) => row.map((cell) => ({ text: cell })));
  if (truncated) {
    const omitted = rows.length - keptRows.length;
    const note = {
      text: `… ${omitted} more row${omitted === 1 ? '' : 's'}${sourceNote ? ` — ${sourceNote}` : ' (see source file)'}`,
      options: { colspan: columns, italic: true, color: stripHash(theme.mutedText), fill: { color: stripHash(mix(theme.background, theme.primary, 0.04)) } },
    };
    displayRows.push([note]);
  }

  // Geometry: header + body rows sized to fill the box exactly.
  const bodyRows = displayRows.length;
  const rowHeight = Math.max(0.2, Math.min(0.5, (box.h - headerHeight) / Math.max(1, bodyRows)));
  const weights = columnWeights(keptColumns, keptRows, columns);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0) || columns;
  const usable = Math.max(box.w - minColumn * columns, 0);
  const colW = weights.map((weight) => minColumn + (weight / totalWeight) * usable);

  let shortened = false;
  function fitCell(text, width, font) {
    const fitted = truncate(text, charsPerLine(width * 0.84, fontSize, font));
    shortened ||= fitted !== text;
    return fitted;
  }
  const headerFill = stripHash(theme.primary);
  const bodyFill = stripHash(theme.background);
  const altFill = stripHash(mix(theme.background, theme.primary, 0.06));
  const borderColor = stripHash(mix(theme.background, theme.primary, 0.2));
  const border = { type: 'solid', color: borderColor, pt: 0.5 };

  const headerRow = keptColumns.map((label, index) => ({
    text: fitCell(normalizeText(label).replace(/\n/g, ' ') || ' ', colW[index], theme.fontHeading),
    options: {
      fill: { color: headerFill },
      color: stripHash(theme.background),
      bold: true,
      fontFace: theme.fontHeading,
      align: 'left',
    },
  }));

  const bodyTable = displayRows.map((row, rowIndex) =>
    row.map((cell, columnIndex) => {
      const text = cell.text ?? '';
      const numeric = isNumericCell(text) && toNumber(text) !== null;
      return {
        text: fitCell(text, cell.options?.colspan ? box.w : colW[columnIndex], theme.fontBody),
        options: {
          fill: { color: rowIndex % 2 === 0 ? bodyFill : altFill },
          color: stripHash(theme.text),
          align: numeric ? 'right' : 'left',
          ...(cell.options || {}),
        },
      };
    }),
  );
  if (shortened) warn('TEXT_OVERFLOW', 'Some table cells were shortened to keep the rows readable.');

  slide.addTable([headerRow, ...bodyTable], {
    x: box.x,
    y: box.y,
    w: box.w,
    h: headerHeight + rowHeight * bodyRows,
    colW,
    rowH: [headerHeight, ...Array.from({ length: bodyRows }, () => rowHeight)],
    border,
    fontFace: theme.fontBody,
    fontSize,
    color: stripHash(theme.text),
    valign: 'middle',
    margin: 0.06,
    fill: { color: bodyFill },
    autoPage: false,
  });

  return {
    rowCount: bodyRows,
    columnCount: columns,
    truncated,
    split,
    fontSize,
  };
}

export default { addTableElement };
