/** Friendly placeholder for lists with no data yet. */
export default function EmptyState({ icon, title, description, action, className = '' }) {
  return (
    <div
      className={`motion-enter flex flex-col items-start gap-3 rounded-md border border-ink-100 border-l-2 border-l-ember-300 bg-panel px-6 py-8 ${className}`}
    >
      {icon ? <div className="text-ink-300">{icon}</div> : null}
      <div className="space-y-1.5">
        <p className="font-display text-base font-semibold text-ink-900">{title}</p>
        {description ? <p className="mx-auto max-w-md text-sm leading-relaxed text-ink-500">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
