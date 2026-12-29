import Badge from '../ui/Badge.jsx';
import { slideTypeLabel } from '../../utils/slideType.js';

/** `Page 3` / `Sheet "Revenue" · B4` chip for one verified source reference. */
function ReferenceChip({ reference }) {
  return (
    <span
      title={`${reference.fileName || 'Source'} — ${reference.refKey}`}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-ink-100 bg-ink-50 px-2 py-0.5 font-mono text-[10px] text-ink-500"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3 shrink-0">
        <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="12" r="9" />
      </svg>
      <span className="truncate">{reference.label || reference.refKey}</span>
      {reference.fileName ? <span className="min-w-0 truncate text-ink-400">· {reference.fileName}</span> : null}
    </span>
  );
}

/** One slide row of the outline: AI content + its verified source trail. */
function OutlineSlide({ slide }) {
  const uncertain = /\[Uncertain:[^\]]*\]/.test(slide.speakerNotes || '');

  return (
    <li className="studio-outline-slide flex gap-3 px-4 py-3.5">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-raised text-[11px] font-bold text-brand">
        {slide.slideNumber}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="dark">{slideTypeLabel(slide.type)}</Badge>
          {uncertain ? <Badge tone="ember">Uncertain claim</Badge> : null}
        </div>

        <p className="mt-1.5 text-sm font-semibold text-ink-950">{slide.title}</p>
        {slide.subtitle ? <p className="text-sm text-ink-500">{slide.subtitle}</p> : null}

        {slide.keyPoints?.length ? (
          <ul className="mt-2 space-y-1">
            {slide.keyPoints.map((point, index) => (
              <li
                key={index}
                className="relative pl-4 text-sm leading-relaxed text-ink-700 before:absolute before:left-0 before:top-2 before:h-1 before:w-1 before:rounded-full before:bg-ink-300"
              >
                {point}
              </li>
            ))}
          </ul>
        ) : null}

        {slide.bodyContent ? (
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">
            {slide.bodyContent}
          </p>
        ) : null}

        {slide.chartRecommendation ? (
          <p className="mt-2 rounded-lg border border-ink-100 bg-ink-50 px-3 py-2 text-xs text-ink-600">
            <span className="font-semibold text-ink-800">Chart · {slide.chartRecommendation.chartType}</span>{' '}
            — {slide.chartRecommendation.description}
          </p>
        ) : null}

        {slide.tableRecommendation ? (
          <p className="mt-2 rounded-lg border border-ink-100 bg-ink-50 px-3 py-2 text-xs text-ink-600">
            <span className="font-semibold text-ink-800">Table</span> — {slide.tableRecommendation.description}
          </p>
        ) : null}

        {/* Source trail: every claim on this slide cites a verified reference. */}
        {slide.sourceReferences?.length ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {slide.sourceReferences.map((reference) => (
              <ReferenceChip key={`${reference.fileId}-${reference.refKey}`} reference={reference} />
            ))}
          </div>
        ) : (
          <p className="mt-2.5 text-xs text-ink-400">No source references on this slide.</p>
        )}
      </div>
    </li>
  );
}

/**
 * The AI-generated outline: slides with type badges, key points, visual
 * recommendations, the verified source reference per slide, and explicit
 * uncertainty markers where a claim could not be traced.
 */
export default function PlanOutline({ plan }) {
  if (!plan?.slides?.length) return null;

  return (
    <section className="studio-outline" aria-label="Slide outline">
      <div className="studio-outline-header">
        <p className="studio-label mb-1.5">Slide outline</p>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-ink-950">{plan.title}</h3>
          <Badge tone="neutral">{plan.slides.length} slides</Badge>
        </div>
        {plan.objective || plan.audience ? (
          <p className="mt-1 text-xs text-ink-500">
            {plan.objective}
            {plan.objective && plan.audience ? ' · ' : ''}
            {plan.audience ? `For ${plan.audience}` : ''}
          </p>
        ) : null}
        {plan.themeHints?.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {plan.themeHints.map((hint) => (
              <span
                key={hint}
                className="rounded-full border border-ember-100 bg-ember-50 px-2 py-0.5 text-[10px] font-medium text-ember-700"
              >
                {hint}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <ol className="studio-outline-list">
        {plan.slides.map((slide) => (
          <OutlineSlide key={slide.slideNumber} slide={slide} />
        ))}
      </ol>
    </section>
  );
}
