import Container from '../ui/Container.jsx';
import SectionHeading from '../ui/SectionHeading.jsx';
import Reveal from './Reveal.jsx';

/** Miniature slide artwork — pure CSS, one composition per deck style. */
function SlideArtwork({ variant }) {
  const titleBar = <div className="h-2 w-3/5 rounded-full bg-ink-900" />;

  switch (variant) {
    case 'pitch':
      return (
        <div className="space-y-2.5">
          <div className="h-3 w-4/5 rounded-full bg-ink-950" />
          <div className="h-1.5 w-2/5 rounded-full bg-ember-600" />
          <div className="flex gap-1.5 pt-1.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 rounded-full bg-ink-300" />
            ))}
          </div>
        </div>
      );
    case 'sales':
      return (
        <div className="space-y-3">
          {titleBar}
          <div className="flex h-12 items-end gap-1.5">
            {[45, 70, 55, 90, 65].map((h, i) => (
              <span
                key={i}
                style={{ height: `${h}%` }}
                className={`flex-1 rounded-t-sm ${i === 3 ? 'bg-ember-600' : 'bg-ink-800'}`}
              />
            ))}
          </div>
        </div>
      );
    case 'research':
      return (
        <div className="space-y-3">
          {titleBar}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              {[0, 1, 2].map((i) => (
                <span key={i} className="block h-1.5 rounded-full bg-ink-200" />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {Array.from({ length: 9 }).map((_, i) => (
                <span key={i} className={`h-3 rounded-[2px] ${i === 4 ? 'bg-ember-200' : 'bg-ink-100'}`} />
              ))}
            </div>
          </div>
        </div>
      );
    case 'training':
      return (
        <div className="space-y-2.5">
          {titleBar}
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-[4px] text-[8px] font-bold text-white ${
                  i === 0 ? 'bg-ember-600' : 'bg-ink-800'
                }`}
              >
                {i + 1}
              </span>
              <span className="h-1.5 flex-1 rounded-full bg-ink-200" />
            </div>
          ))}
        </div>
      );
    case 'marketing':
      return (
        <div className="space-y-3">
          <div className="flex items-start gap-2">
            <span className="font-display text-2xl leading-none text-ember-500">“</span>
            <div className="space-y-1.5 pt-1">
              <span className="block h-1.5 w-20 rounded-full bg-ink-800" />
              <span className="block h-1.5 w-16 rounded-full bg-ink-300" />
            </div>
          </div>
          <div className="h-1.5 w-1/3 rounded-full bg-ink-200" />
        </div>
      );
    case 'academic':
    default:
      return (
        <div className="space-y-2">
          {titleBar}
          <div className="space-y-1.5">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`block h-1.5 rounded-full ${i === 3 ? 'w-1/2 bg-ink-900' : 'w-full bg-ink-200'}`}
              />
            ))}
          </div>
          <div className="h-1 w-1/4 rounded-full bg-ember-500" />
        </div>
      );
  }
}

const EXAMPLES = [
  { variant: 'pitch', label: 'Pitch deck', description: 'Problem, solution, market, ask.' },
  { variant: 'sales', label: 'Sales report', description: 'Quarterly numbers with real charts.' },
  { variant: 'research', label: 'Research', description: 'Method, findings, cited sources.' },
  { variant: 'training', label: 'Training', description: 'Step-by-step onboarding material.' },
  { variant: 'marketing', label: 'Marketing', description: 'Campaign recap and creative pull-outs.' },
  { variant: 'academic', label: 'Academic', description: 'Structured around a paper or thesis.' },
];

export default function Examples() {
  return (
    <section id="examples" className="border-b border-ink-100 bg-paper">
      <Container className="py-16 sm:py-20 lg:py-24">
        <Reveal>
          <SectionHeading
            eyebrow="Presentation examples"
            title="One engine, nine kinds of deck"
            description="Pick a presentation type and a visual style — the planner shapes the content to match."
          />
        </Reveal>

        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {EXAMPLES.map((example, index) => (
            <li key={example.label} className="group">
              <Reveal delay={index * 0.06}>
                <div className="rounded-xl border border-ink-100 bg-white p-3 transition-all duration-200 group-hover:-translate-y-1 group-hover:border-ink-200 group-hover:shadow-[0_16px_36px_-24px_rgba(10,13,18,0.45)]">
                  <div className="aspect-[16/9] overflow-hidden rounded-lg border border-ink-100 bg-white p-4">
                    <SlideArtwork variant={example.variant} />
                  </div>
                  <div className="flex items-baseline justify-between gap-3 px-1 pb-1 pt-3">
                    <p className="text-sm font-semibold text-ink-950">{example.label}</p>
                    <p className="text-right text-xs text-ink-400">{example.description}</p>
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
