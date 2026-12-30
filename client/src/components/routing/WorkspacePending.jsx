import { useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getExportPreview } from '../export/exportPreview.js';
import Logo from '../ui/Logo.jsx';
import { Skeleton } from '../dashboard/lightswind/Skeleton.jsx';
import './workspacePending.css';

// Adapted from Lightswind Top Loader's fixed container and translated bar.
// The pending view owns its lifetime; the stroke indicates activity only.
// https://lightswind.com/components/top-loader
function TopLoader() {
  return <div className="sf-top-loader top-loader" aria-hidden="true"><span className="top-loader-bar" /></div>;
}

export function PendingContent({ label = 'Loading presentation workspace…', editor = false }) {
  return <div className="sf-pending-content" data-editor={editor || undefined} role="status">
    <TopLoader />
    <span className="sr-only">{label}</span>
    <Skeleton className="sf-pending-title" />
    <div className="sf-pending-layout">
      <Skeleton className="sf-pending-primary" />
      <Skeleton className="sf-pending-secondary" />
    </div>
  </div>;
}

export function PresentationPending() {
  const { user } = useAuth();
  const { presentationId } = useParams();
  const [params] = useSearchParams();
  const preview = params.get('view') === 'export' && getExportPreview(user, presentationId);
  return <WorkspacePending compact={Boolean(preview)} />;
}

export default function WorkspacePending({ label, editor, compact }) {
  return <main className="sf-workspace-pending">
    <header><Logo size="sm" to="/dashboard" /></header>
    {compact ? <p className="sf-pending-note" role="status"><TopLoader />Opening presentation export…</p> :
      <PendingContent label={label} editor={editor} />}
  </main>;
}
