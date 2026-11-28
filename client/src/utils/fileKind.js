/** Display names for the canonical file kinds the server reports. */
export const FILE_KIND_LABELS = {
  pdf: 'PDF',
  docx: 'Word',
  xlsx: 'Excel',
  csv: 'CSV',
  pptx: 'PowerPoint',
  txt: 'Text',
  png: 'Image',
  jpeg: 'Image',
  webp: 'Image',
};

/** Canonical kind for a filename — mirrors the server's extension mapping. */
export function kindOf(fileName = '') {
  const extension = String(fileName).split('.').pop()?.toLowerCase() || '';
  if (extension === 'jpg') return 'jpeg';
  return extension;
}

export function labelFor(kind) {
  return FILE_KIND_LABELS[kind] || (kind ? kind.toUpperCase() : 'File');
}

export default FILE_KIND_LABELS;
