/**
 * Plain-text parser.
 *
 * Line-oriented: every non-empty line becomes a text block anchored to its
 * 1-based line number, and Markdown-style `#` headings become sections so a
 * structured .txt still groups cleanly.
 */
import fsp from 'node:fs/promises';
import { src } from '../sourceReferenceService.js';
import { cleanText, clampText, sectionsFromHeadings } from './helpers.js';

const HEADING = /^(#{1,6})\s+(.*)$/;

export default {
  id: 'txt',

  async parse({ filePath }) {
    const raw = await fsp.readFile(filePath, 'utf8');
    const lines = raw.split(/\r?\n/);

    const textBlocks = [];

    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (!trimmed) return;

      const heading = trimmed.match(HEADING);
      if (heading) {
        textBlocks.push({
          type: 'heading',
          level: heading[1].length,
          text: clampText(cleanText(heading[2])),
          source: src.txt(index + 1),
        });
        return;
      }

      textBlocks.push({
        type: 'paragraph',
        text: clampText(cleanText(trimmed)),
        source: src.txt(index + 1),
      });
    });

    return {
      metadata: {
        lineCount: lines.length,
        characterCount: raw.length,
        encoding: 'utf-8',
      },
      textBlocks,
      sections: sectionsFromHeadings(textBlocks),
      tables: [],
      images: [],
      sheets: [],
    };
  },
};
