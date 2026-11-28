import Spinner from './Spinner.jsx';

/** Route-level loading state while a page or session check resolves. */
export default function FullScreenLoader({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper">
      <div className="flex flex-col items-center gap-4">
        <Spinner size="lg" label={label} />
      </div>
    </div>
  );
}
