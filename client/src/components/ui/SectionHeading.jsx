/**
 * Standard section heading: eyebrow + title + optional description.
 * `tone="dark"` is for ink-background sections.
 */
export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'center',
  tone = 'light',
  className = '',
}) {
  const alignment = align === 'left' ? 'items-start text-left' : 'items-center text-center';
  const titleColor = tone === 'dark' ? 'text-white' : 'text-ink-950';
  const descriptionColor = tone === 'dark' ? 'text-ink-300' : 'text-ink-500';
  const eyebrowColor = tone === 'dark' ? 'text-ember-400' : 'text-ember-700';

  return (
    <div className={`flex flex-col gap-3 ${alignment} ${className}`}>
      {eyebrow ? (
        <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${eyebrowColor}`}>{eyebrow}</p>
      ) : null}
      <h2 className={`max-w-3xl text-3xl font-semibold leading-[1.12] sm:text-4xl ${titleColor}`}>{title}</h2>
      {description ? (
        <p className={`max-w-2xl text-base leading-relaxed sm:text-lg ${descriptionColor}`}>{description}</p>
      ) : null}
    </div>
  );
}
