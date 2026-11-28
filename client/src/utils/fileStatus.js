/** Processing states shared by the file list and the inspector. */
export const STATUS_META = {
  uploaded: { label: 'Queued', tone: 'neutral', busy: false },
  processing: { label: 'Processing', tone: 'ember', busy: true },
  processed: { label: 'Processed', tone: 'success', busy: false },
  failed: { label: 'Failed', tone: 'ember', busy: false },
};

export function statusMeta(status) {
  return STATUS_META[status] || { label: status || 'Unknown', tone: 'neutral', busy: false };
}

export default STATUS_META;
