import Spinner from './Spinner.jsx';
import StudioIcon from './StudioIcon.jsx';

/** Route-level loading state while a page or session check resolves. */
export default function FullScreenLoader({ label = 'Loading…', workspace = false }) {
  if (workspace) {
    return (
      <div className="studio-loader">
        <div className="studio-loader-card motion-enter">
          <StudioIcon name="slides" size={22} />
          <Spinner size="sm" label={label} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper">
      <div className="flex flex-col items-center gap-4">
        <Spinner size="lg" label={label} />
      </div>
    </div>
  );
}
