import { promisify } from 'node:util';
import yauzl from 'yauzl';

const openZip = promisify(yauzl.open);
const MAX_ENTRIES = 2048;
const MAX_ENTRY_BYTES = 16 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;

export async function inspectOfficeArchive(filePath, limits = {}) {
  const zip = await openZip(filePath, { lazyEntries: true, autoClose: false, strictFileNames: true });
  const seen = new Set();
  let total = 0;
  try {
    if (zip.entryCount > (limits.entries ?? MAX_ENTRIES)) throw new Error('Office archive has too many entries.');
    for await (const entry of zip.eachEntry()) {
      const key = entry.fileName.toLowerCase();
      if (seen.has(key) || key.includes('\0')) throw new Error('Invalid Office entry name.');
      seen.add(key);
      total += entry.uncompressedSize;
      if (entry.uncompressedSize > (limits.entryBytes ?? MAX_ENTRY_BYTES)
          || total > (limits.totalBytes ?? MAX_ARCHIVE_BYTES)) {
        throw new Error('Office archive exceeds decompression limits.');
      }
      if (key.endsWith('/') && entry.uncompressedSize === 0) continue;
      const isXml = key.endsWith('.xml') || key.endsWith('.rels');
      const stream = await promisify(zip.openReadStream.bind(zip))(entry);
      let tail = '';
      for await (const chunk of stream) {
        if (!isXml) continue;
        const text = tail + chunk.toString('latin1');
        if (/\0|<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('Unsupported Office XML declaration or encoding.');
        tail = text.slice(-12);
      }
    }
  } finally {
    zip.close();
  }
}
