import { Link } from 'react-router-dom';
import Spinner from './Spinner.jsx';

const VARIANTS = {
  primary: 'bg-brand text-brand-ink hover:bg-brand-strong',
  secondary: 'bg-raised text-ink-900 border border-ink-200 hover:border-ink-300 hover:bg-ink-50',
  dark: 'bg-paper text-ink-900 border border-ink-200 hover:bg-raised',
  ghost: 'text-ink-600 hover:text-ink-900 hover:bg-ink-100',
  danger: 'bg-panel text-danger-text border border-danger-line hover:bg-danger-surface',
};

const SIZES = {
  sm: 'h-9 px-3.5 text-sm gap-1.5',
  md: 'h-11 px-5 text-sm gap-2',
  lg: 'h-12 px-6 text-[15px] gap-2',
};

/** Shared class builder so links and buttons stay visually identical. */
export function buttonClasses({ variant = 'primary', size = 'md', className = '' } = {}) {
  return [
    'inline-flex items-center justify-center rounded-md font-semibold',
    'motion-press',
    'disabled:cursor-not-allowed disabled:opacity-60',
    VARIANTS[variant],
    SIZES[size],
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled = false,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {loading ? <Spinner size="sm" tone="current" /> : null}
      {children}
    </button>
  );
}

/** Navigation-flavoured button: renders a router <Link> with the same styles. */
export function ButtonLink({
  to,
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) {
  return (
    <Link to={to} className={buttonClasses({ variant, size, className })} {...props}>
      {children}
    </Link>
  );
}
