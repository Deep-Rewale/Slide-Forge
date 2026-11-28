/** Friendly placeholder for lists with no data yet. */
export default function EmptyState({ icon, title, description, action, className = '' }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-ink-200 bg-white/60 px-6 py-12 text-center ${className}`}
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
