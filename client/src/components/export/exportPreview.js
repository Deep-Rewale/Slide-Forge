// Keep the last preview in memory for the signed-in tab. The export route
// checks the server again before enabling Generate or Download.
const lastExport = new WeakMap();

export function canExport(record) {
  return Boolean(record?.plan && record.generation) && record.status !== 'analyzing';
}

export function getExportPreview(user, id) {
  const preview = lastExport.get(user);
  return preview?.record.id === id ? preview : null;
}

export function forgetExportPreview(user, id) {
  if (getExportPreview(user, id)) lastExport.delete(user);
}

export function rememberExportPreview(user, record) {
  if (!canExport(record)) {
    forgetExportPreview(user, record.id);
    return;
  }
  const previous = getExportPreview(user, record.id);
  const slide = previous && previous.record.planVersion === record.planVersion ? previous.slide : 0;
  lastExport.set(user, { record, slide });
}

export function seedExportPreview(user, record) {
  if (!canExport(record)) return;
  const previous = getExportPreview(user, record.id);
  if (!previous || previous.record.planVersion < record.planVersion) rememberExportPreview(user, record);
}
