import { Link } from 'react-router-dom';

const MARK = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7 shrink-0">
    <rect x="3" y="4" width="13" height="10" rx="2.5" className="fill-ink-900" opacity="0.85" />
    <rect x="8" y="9.5" width="13" height="10" rx="2.5" className="fill-ember-700" />
    <path
      d="M11.2 13.4h6M11.2 16.2h3.6"
      stroke="white"
      strokeWidth="1.6"
      strokeLinecap="round"
      opacity="0.95"
    />
  </svg>
);

export default function Logo({ to = '/', className = '', size = 'md' }) {
  const textSize = size === 'sm' ? 'text-base' : 'text-lg';
  return (
    <Link to={to} className={`inline-flex items-center gap-2.5 ${className}`} aria-label="SlideForge home">
      {MARK}
      <span className={`font-display font-semibold tracking-tight text-ink-950 ${size === 'sm' ? '' : textSize}`}>
        Slide<span className="text-ember-700">Forge</span>
      </span>
    </Link>
  );
}
