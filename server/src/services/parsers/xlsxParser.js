/**
 * Spreadsheet parser (xlsx / xlsm) built on exceljs.
 *
 * Produces:
 *   sheets   — one entry per worksheet with its full (bounded) grid
 *   textBlocks — one flattened row per non-empty row, anchored to the first
 *                non-empty cell so every row cites sheet + cell
 *
 * `tables` stays empty on purpose: a workbook's grid lives in `sheets`.
 */
import ExcelJS from 'exceljs';
import { EXTRACTION_LIMITS } from '../../config/constants.js';
import { src } from '../sourceReferenceService.js';
import { cleanText, clampText, columnLetter } from './helpers.js';

/** Render any exceljs cell value as plain text. */
export function cellToText(value) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';

  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) {
      return value.richText.map((run) => run.text ?? '').join('');
    }
    if (value.formula !== undefined || value.result !== undefined) {
      return value.result == null ? '' : String(value.result);
    }
    if (value.text !== undefined) return String(value.text);
    if (value.hyperlink !== undefined) return String(value.text ?? value.hyperlink);
    if (value.error !== undefined) return String(value.error);
    return '';
  }

  return String(value);
}

export default {
  id: 'xlsx',

  async parse({ filePath, pictures }) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);

    const sheets = [];
    const textBlocks = [];
    let truncated = false;

    for (const worksheet of workbook.worksheets) {
      if (sheets.length >= EXTRACTION_LIMITS.maxSheets) {
        truncated = true;
        break;
      }
      if (pictures) for (const [index, image] of worksheet.getImages().entries()) {
        if (!pictures.room()) break;
        const media = workbook.getImage(image.imageId);
        const kind = String(media?.extension).toLowerCase();
        const { nativeCol, nativeRow } = image.range?.tl ?? {};
        if (media?.buffer && ['png', 'jpeg', 'jpg', 'webp'].includes(kind)) {
          await pictures.add(media.buffer, `image/${kind === 'jpg' ? 'jpeg' : kind}`, {
            locator: { kind: 'xlsx', sheet: worksheet.name, imageIndex: index, row: nativeRow + 1, column: nativeCol + 1 },
          });
        }
      }

      const maxRows = Math.min(worksheet.rowCount || 0, EXTRACTION_LIMITS.maxTableRows);
      const maxCols = Math.min(worksheet.columnCount || 0, EXTRACTION_LIMITS.maxTableCols);
      const rows = [];

      for (let rowIndex = 1; rowIndex <= maxRows; rowIndex += 1) {
        const row = worksheet.getRow(rowIndex);
        const cells = [];
        for (let colIndex = 1; colIndex <= maxCols; colIndex += 1) {
          cells.push(cellToText(row.getCell(colIndex).value));
        }
        rows.push(cells);

        if (textBlocks.length >= EXTRACTION_LIMITS.maxTextBlocks) {
          truncated = true;
          continue;
        }

        const populated = [];
        let firstFilledColumn = 0;
        for (let colIndex = 0; colIndex < cells.length; colIndex += 1) {
          const text = cleanText(cells[colIndex]);
          if (!text) continue;
          if (!firstFilledColumn) firstFilledColumn = colIndex + 1;
          populated.push(text);
        }
        if (populated.length === 0) continue;

        textBlocks.push({
          type: 'paragraph',
          text: clampText(populated.join(' ')),
          source: src.xlsx(
            worksheet.name,
            `${columnLetter(firstFilledColumn)}${rowIndex}`,
          ),
        });
      }

      // Styling can leave phantom rows/columns declared in the sheet's
      // dimension: drop trailing rows and columns that are entirely empty.
      while (rows.length > 0 && rows[rows.length - 1].every((cell) => cell === '')) {
        rows.pop();
      }
      let width = maxCols;
      while (width > 0 && rows.every((row) => (row[width - 1] ?? '') === '')) width -= 1;
      const trimmedRows = rows.map((row) => row.slice(0, width));

      sheets.push({
        name: worksheet.name,
        rowCount: trimmedRows.length,
        columnCount: width,
        rows: trimmedRows,
        source: src.xlsx(worksheet.name, 'A1'),
      });    }

    return {
      metadata: {
        sheetCount: workbook.worksheets.length,
        sheetNames: workbook.worksheets.map((worksheet) => worksheet.name),
        truncated,
      },
      textBlocks,
      sections: [],
      tables: [],
      images: [],
      sheets,
    };
  },
};
