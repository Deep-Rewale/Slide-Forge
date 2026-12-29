const SIZES = {
  sm: 'h-4 w-4 border-2',
  md: 'h-5 w-5 border-2',
  lg: 'h-8 w-8 border-[3px]',
};

const TONES = {
  default: 'border-ink-200 border-t-ink-900',
  invert: 'border-white/40 border-t-white',
  current: 'border-current/30 border-t-current',
};

export default function Spinner({ size = 'md', tone = 'default', label, className = '' }) {
  const spinner = (
    <span
      role="status"
      aria-label={label || 'Loading'}
      className={`inline-block animate-spin rounded-full border-solid ${SIZES[size]} ${TONES[tone]} ${className}`}
    />
  );

  if (!label) return spinner;

  return (
    <span className="inline-flex items-center gap-2">
      {spinner}
      <span className="text-sm text-ink-500">{label}</span>
    </span>
  );
}
