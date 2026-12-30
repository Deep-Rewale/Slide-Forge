// Adapted from Lightswind Skeleton (MIT; see LICENSE).
export function Skeleton({ className, variant = 'default', width, height, style, ...props }) {
  const variants = { default: 'rounded-md', circle: 'rounded-full', rounded: 'rounded-xl', square: 'rounded-none' };

  return <div className={`db-skeleton db-skeleton-wave ${variants[variant]} ${className || ''}`}
    {...props} style={{ width, height, ...style }} aria-hidden="true" />;
}
