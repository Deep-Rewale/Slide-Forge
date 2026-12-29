const TONES = {
  neutral: 'bg-ink-50 text-ink-600 border-ink-100',
  ember: 'bg-ember-50 text-ember-700 border-ember-100',
  dark: 'bg-paper text-ink-800 border-ink-200',
  success: 'bg-success-50 text-success-700 border-success-600/20',
  error: 'bg-danger-surface text-danger-text border-danger-line',
  outline: 'bg-transparent text-ink-500 border-ink-200',
};

export default function Badge({ tone = 'neutral', className = '', children }) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5',
        'text-xs font-medium tracking-wide',
        TONES[tone],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </span>
  );
}
