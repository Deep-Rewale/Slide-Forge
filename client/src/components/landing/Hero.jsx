import { motion, useReducedMotion } from 'framer-motion';
import Container from '../ui/Container.jsx';
import { ButtonLink } from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';

const SOURCE_CHIPS = [
  { kind: 'PDF', name: 'q4-report.pdf' },
  { kind: 'XLSX', name: 'sales.xlsx' },
  { kind: 'PNG', name: 'diagram.png' },
];

const SLIDE_SKELETON = [
  { width: 'w-2/3', tone: 'bg-ink-900' },
  { width: 'w-1/3', tone: 'bg-ember-600' },
  { width: 'w-full', tone: 'bg-ink-100' },
  { width: 'w-5/6', tone: 'bg-ink-100' },
];

/**
 * Hero: the promise, the CTA and an abstract "file in → slide out" visual.
 * Everything is drawn with CSS/SVG — no image assets required.
 */
export default function Hero() {
  const reduceMotion = useReducedMotion();

  const rise = (delay) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] },
        };

  return (
    <section className="relative overflow-hidden border-b border-ink-100 bg-paper">
      {/* Very soft radial warmth behind the headline. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[32rem] w-[42rem] -translate-x-1/2 rounded-full bg-ember-100/60 blur-3xl"
      />

      <Container className="relative py-16 sm:py-20 lg:py-28">
        <div className="grid items-center gap-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div>
            <motion.div {...rise(0)}>
              <Badge tone="ember">
                <span className="h-1.5 w-1.5 rounded-full bg-ember-500" aria-hidden="true" />
                File → Presentation engine
              </Badge>
            </motion.div>

            <motion.h1
              {...rise(0.08)}
              className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight text-ink-950 sm:text-5xl lg:text-6xl"
            >
              Anything in.
              <br />
              <span className="text-ember-700">Presentation out.</span>
            </motion.h1>

            <motion.p
              {...rise(0.16)}
              className="mt-6 max-w-xl text-lg leading-relaxed text-ink-500 sm:text-xl"
            >
              Turn PDFs, documents, spreadsheets and images into editable presentations — planned,
              generated and traced back to the source.
            </motion.p>

            <motion.div {...rise(0.24)} className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <ButtonLink to="/register" size="lg" className="sm:min-w-56">
                Create presentation
              </ButtonLink>
              <ButtonLink to="/#how-it-works" variant="secondary" size="lg">
                See how it works →
              </ButtonLink>
            </motion.div>

            <motion.dl
              {...rise(0.32)}
              className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-ink-100 pt-6"
            >
              {[
                { term: '7+', detail: 'input formats' },
                { term: '100%', detail: 'editable PPTX' },
                { term: '0', detail: 'invented facts' },
              ].map((stat) => (
                <div key={stat.detail}>
                  <dt className="font-display text-2xl font-semibold text-ink-950">{stat.term}</dt>
                  <dd className="mt-1 text-sm text-ink-500">{stat.detail}</dd>
                </div>
              ))}
            </motion.dl>
          </div>

          {/* Pipeline mock: sources on the left, generated slide on the right. */}
          <motion.div
            initial={reduceMotion ? undefined : { opacity: 0, y: 26 }}
            animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative"
          >
            <div className="rounded-2xl border border-ink-200 bg-white p-4 shadow-[0_30px_70px_-38px_rgba(10,13,18,0.55)] sm:p-5">
              <div className="flex items-center justify-between border-b border-ink-100 pb-3">
                <div className="flex gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-ink-200" />
                  <span className="h-2.5 w-2.5 rounded-full bg-ink-200" />
                  <span className="h-2.5 w-2.5 rounded-full bg-ink-200" />
                </div>
                <span className="font-mono text-[11px] text-ink-400">presentation.pptx</span>
              </div>

              <div className="grid grid-cols-[1fr_auto_1.1fr] items-center gap-3 pt-5 sm:gap-4">
                <div className="space-y-2.5">
                  {SOURCE_CHIPS.map((chip, index) => (
                    <motion.div
                      key={chip.kind}
                      initial={reduceMotion ? undefined : { opacity: 0, x: -10 }}
                      animate={reduceMotion ? undefined : { opacity: 1, x: 0 }}
                      transition={{ duration: 0.45, delay: 0.45 + index * 0.12 }}
                      className="flex items-center gap-2 rounded-lg border border-ink-100 bg-ink-50 px-2.5 py-2"
                    >
                      <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ember-700 ring-1 ring-ink-100">
                        {chip.kind}
                      </span>
                      <span className="truncate text-xs text-ink-600">{chip.name}</span>
                    </motion.div>
                  ))}
                </div>

                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                  className="h-5 w-5 text-ink-300"
                >
                  <path d="M4 12h15M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>

                <motion.div
                  initial={reduceMotion ? undefined : { opacity: 0, scale: 0.97 }}
                  animate={reduceMotion ? undefined : { opacity: 1, scale: 1 }}
                  transition={{ duration: 0.5, delay: 0.75 }}
                  className="rounded-xl border border-ink-200 bg-white p-3 shadow-sm"
                  aria-hidden="true"
                >
                  <div className="space-y-2">
                    {SLIDE_SKELETON.map((line, index) => (
                      <div
                        key={index}
                        className={`h-2 rounded-full ${line.width} ${line.tone} ${
                          index === 0 ? 'h-2.5' : ''
                        }`}
                      />
                    ))}
                  </div>

                  <div className="mt-4 flex h-14 items-end gap-1.5">
                    {[38, 62, 48, 84, 70].map((height, index) => (
                      <motion.div
                        key={index}
                        initial={reduceMotion ? undefined : { height: 4 }}
                        animate={reduceMotion ? undefined : { height: `${height}%` }}
                        transition={{ duration: 0.5, delay: 0.95 + index * 0.07, ease: 'easeOut' }}
                        className={`flex-1 rounded-t ${index === 3 ? 'bg-ember-600' : 'bg-ink-800'}`}
                        style={reduceMotion ? { height: `${height}%` } : undefined}
                      />
                    ))}
                  </div>
                </motion.div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3.5">
                <span className="font-mono text-[11px] text-ink-400">14 slides · speaker notes</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-success-700">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
                    <path d="m5 12.5 4.2 4.2L19 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Sources verified
                </span>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="absolute -bottom-5 -right-5 hidden rounded-xl border border-ink-200 bg-white px-4 py-3 shadow-lg sm:block"
            >
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-400">Output</p>
              <p className="mt-0.5 font-display text-sm font-semibold text-ink-950">Fully editable .pptx</p>
            </div>
          </motion.div>
        </div>
      </Container>
    </section>
  );
}
