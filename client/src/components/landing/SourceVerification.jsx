import Container from '../ui/Container.jsx';
import SectionHeading from '../ui/SectionHeading.jsx';
import Reveal from './Reveal.jsx';

const GUARANTEES = [
  'Source facts keep file, page, sheet and cell metadata.',
  'AI-written summaries are labelled as summaries, never as quotes.',
  'Recommendations are labelled as suggestions — not evidence.',
  'Nothing factual is invented to fill a slide.',
];

function Tag({ tone, children }) {
  const tones = {
    fact: 'bg-ember-400/15 text-ember-400 ring-ember-400/30',
    summary: 'bg-white/10 text-ink-300 ring-white/15',
    recommendation: 'bg-white/10 text-white ring-white/15',
  };
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ring-1 ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function SourceLine({ children }) {
  return (
    <p className="mt-3 inline-flex items-start gap-1.5 rounded-md bg-black/30 px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-ink-300">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember-400"
      >
        <path d="M7 3.5h7l4 4v13a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 20.5V5A1.5 1.5 0 0 1 7 3.5Z" />
        <path d="M14 3.5v4h4" />
      </svg>
      {children}
    </p>
  );
}

/**
 * The product's differentiator: three differently-labelled pieces of content
 * so the difference between evidence and generation is visible at a glance.
 */
export default function SourceVerification() {
  return (
    <section id="source-verification" className="bg-ink-950">
      <Container className="py-16 sm:py-20 lg:py-24">
        <div className="grid items-start gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
          <Reveal>
            <SectionHeading
              align="left"
              tone="dark"
              eyebrow="Source verification"
              title="Every claim knows where it came from"
              description="SlideForge tracks provenance through the whole pipeline. The moment information enters a slide, it carries the file, page or cell it came from — and it is labelled for what it actually is."
            />

            <ul className="mt-8 space-y-3.5">
              {GUARANTEES.map((guarantee) => (
                <li key={guarantee} className="flex items-start gap-3 text-sm leading-relaxed text-ink-300">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-ember-400"
                  >
                    <path d="m5 12.5 4.2 4.2L19 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {guarantee}
                </li>
              ))}
            </ul>
          </Reveal>

          <div className="space-y-4">
            <Reveal delay={0.05}>
              <article className="rounded-xl border border-ink-800 bg-ink-900 p-5">
                <div className="flex items-center justify-between gap-3">
                  <Tag tone="fact">Source fact</Tag>
                  <span className="font-mono text-[11px] text-ink-500">evidence</span>
                </div>
                <p className="mt-3 font-display text-lg font-semibold leading-snug text-white">
                  “Revenue increased by 23%”
                </p>
                <SourceLine>sales.xlsx · sheet Q4 · cell F18</SourceLine>
              </article>
            </Reveal>

            <Reveal delay={0.12}>
              <article className="rounded-xl border border-ink-800 bg-ink-900 p-5">
                <div className="flex items-center justify-between gap-3">
                  <Tag tone="summary">AI summary</Tag>
                  <span className="font-mono text-[11px] text-ink-500">derived</span>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-200">
                  Growth was concentrated in the enterprise segment, with Q4 outperforming the rest of the year.
                </p>
                <SourceLine>report.pdf · page 14 · 3 supporting blocks</SourceLine>
              </article>
            </Reveal>

            <Reveal delay={0.19}>
              <article className="rounded-xl border border-ink-800 bg-ink-900 p-5">
                <div className="flex items-center justify-between gap-3">
                  <Tag tone="recommendation">AI recommendation</Tag>
                  <span className="font-mono text-[11px] text-ink-500">suggestion</span>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-200">
                  Prioritise enterprise expansion next quarter — clearly labelled as advice, not evidence.
                </p>
              </article>
            </Reveal>
          </div>
        </div>
      </Container>
    </section>
  );
}
