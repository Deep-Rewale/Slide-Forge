import { Link } from 'react-router-dom';

const MARK = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7 shrink-0">
    <path d="M3 4h18l-5 5H3z" className="fill-brand" />
    <path d="M3 10h12l-5 5H3z" className="fill-brand" opacity=".72" />
    <path d="M3 16h6l-5 5H3z" className="fill-brand" opacity=".45" />
  </svg>
);

export default function Logo({ to = '/', className = '', size = 'md', reloadDocument = false }) {
  const textSize = size === 'sm' ? 'text-base' : 'text-lg';
  return (
    <Link to={to} reloadDocument={reloadDocument} className={`inline-flex items-center gap-2.5 ${className}`} aria-label="SlideForge home">
      {MARK}
      <span className={`font-display font-semibold tracking-tight text-ink-950 ${size === 'sm' ? '' : textSize}`}>
        SlideForge
      </span>
    </Link>
  );
}
