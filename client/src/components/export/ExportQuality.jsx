import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getQuality } from '../../services/presentation.service.js';
import useAsync from '../../hooks/useAsync.js';

const messages = {
  queued: 'Quality analysis is queued.',
  processing: 'Quality analysis is running.',
  stale: 'The last report is for an older revision.',
  failed: 'The last quality analysis failed.',
  not_analyzed: 'No quality report for this revision.',
};

export default function ExportQuality({ record, editor, active, ready, children }) {
  // Refresh on revision changes and completion without removing the last report.
  const read = useCallback(() => getQuality(record.id), [record.id, record.planVersion, ready]);
  const { data, isLoading, isError } = useAsync(read);
  const current = data?.status === 'current' && data.reportStatus === 'current' &&
    data.presentationVersion === record.planVersion && data.report?.presentationVersion === record.planVersion;
  const summary = current ? data.report.summary : null;
  return <section className="sf-export-quality" aria-label="Quality and validation">
    <h2>Quality and validation</h2>
    {summary ? <>
      <p>{summary.total} {summary.total === 1 ? 'finding' : 'findings'} in the saved revision</p>
      {!!data.report.findings.length && <details>
        <summary>Show findings</summary>
        <ul>{data.report.findings.slice(0, 3).map(finding => <li key={finding.id}>
          {finding.slideNumber ? `Slide ${finding.slideNumber}: ` : ''}{finding.title}
        </li>)}</ul>
      </details>}
    </> : <p>{isLoading ? 'Checking the saved revision…' : isError ? 'Quality details are unavailable.' :
      messages[data?.status] || 'No current quality report.'}</p>}
    {children}
    {!active && <Link to={`${editor}?panel=quality`} state={{ projectId: record.project }}>Open Quality in the editor</Link>}
  </section>;
}
