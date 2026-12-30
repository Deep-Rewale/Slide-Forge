import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { UploadFileGlyph } from '../dashboard/lightswind/UploadPipeline.jsx';
import '../dashboard/creation.css';

export default function ReviewSources({ files, project, compact }) {
  if (!files?.length) return null;
  const count = `${files.length} ${files.length === 1 ? 'source document' : 'source documents'}`;
  const links = <ul>{files.map(file => <li key={file.id}><UploadFileGlyph name={file.originalName} />
    {file.processingStatus === 'processed' ?
      <Link to={`${project}?source=${encodeURIComponent(file.id)}`}>{file.originalName}</Link> :
      <span>{file.originalName}</span>}
    {file.processingStatus === 'processed' && <Check size={14} aria-label="Extracted" />}</li>)}</ul>;
  if (compact) return <details className="d4-review-sources d41-source-summary">
    <summary>{count}</summary>{links}
  </details>;
  return <section className="d4-review-sources" aria-label="Sources used">
    <h2>Source evidence</h2>
    <p>{count}</p>
    {links}
    <Link to={project}>Open source library</Link>
  </section>;
}
