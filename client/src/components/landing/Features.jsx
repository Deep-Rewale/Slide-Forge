import Container from '../ui/Container.jsx';
import SectionHeading from '../ui/SectionHeading.jsx';
import Reveal from './Reveal.jsx';

const ICONS = {
  editable: (
    <>
      <path d="M7 3.5h7l4 4v13a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 20.5V5A1.5 1.5 0 0 1 7 3.5Z" />
      <path d="M14 3.5v4h4" />
      <path d="M8.5 12.5h7M8.5 16h4.5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.4 7 9 4.1-1.6 7-4.8 7-9V6l-7-2.5Z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </>
  ),
  layers: (
    <>
      <path d="m12 4 8 4.5-8 4.5-8-4.5L12 4Z" />
      <path d="m4 13 8 4.5 8-4.5" />
    </>
  ),
  notes: (
    <>
      <rect x="5" y="4.5" width="14" height="15" rx="1.5" />
      <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" />
    </>
  ),
  chart: (
    <>
      <path d="M4 4v16h16" />
      <path d="M8 17v-4.5M12.5 17V9M17 17v-6" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 4.5V9h-4.5" />
    </>
  ),
};

const FEATURES = [
  {
    icon: 'editable',
    title: 'Genuinely editable PPTX',
    description:
      'Text stays text, tables stay tables and charts stay charts — native PowerPoint elements you can restyle, not a flat image.',
  },
  {
    icon: 'shield',
    title: 'Source verification',
    description:
      'Every important claim keeps its file, page, sheet and cell. Facts, summaries and suggestions are labelled separately.',
  },
  {
    icon: 'layers',
    title: 'Types and styles on tap',
    description:
      'Nine presentation types from pitch deck to research, paired with eight visual styles — chosen before generation.',
  },
  {
    icon: 'chart',
    title: 'Charts from your data',
    description:
      'Numeric ranges in spreadsheets and CSVs become real charts with editable data, not screenshots of numbers.',
  },
  {
    icon: 'notes',
    title: 'Speaker notes',
    description:
      'Generate presenter notes for any or all slides, grounded in the source material rather than free-written filler.',
  },
  {
    icon: 'refresh',
    title: 'Regenerate one slide',
    description:
      'Not happy with slide 7? Rebuild it alone while the rest of the deck stays exactly as you left it.',
  },
];

const PRESENTATION_TYPES = [
  'Business',
  'Academic',
  'Research',
  'Sales',
  'Pitch deck',
  'Training',
  'Marketing',
  'Report',
  'General',
];

const VISUAL_STYLES = ['Professional', 'Minimal', 'Modern', 'Corporate', 'Academic', 'Creative', 'Dark', 'Clean'];

function FeatureCard({ feature, index }) {
  return (
    <li className="h-full rounded-xl border border-ink-100 bg-white p-6 transition-colors hover:border-ink-200">
      <Reveal delay={index * 0.06} className="h-full">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-ink-950 text-white">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-5 w-5"
          >
            {ICONS[feature.icon]}
          </svg>
        </span>
        <h3 className="mt-4 text-base font-semibold text-ink-950">{feature.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">{feature.description}</p>
      </Reveal>
    </li>
  );
}

export default function Features() {
  return (
    <section id="features" className="border-b border-ink-100 bg-white">
      <Container className="py-16 sm:py-20 lg:py-24">
        <Reveal>
          <SectionHeading
            eyebrow="Features"
            title="Built like a document pipeline, finished like a design tool"
            description="Everything below runs on real application logic — parsing, planning, generation and verification — with AI doing the reading."
          />
        </Reveal>

        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, index) => (
            <FeatureCard key={feature.title} feature={feature} index={index} />
          ))}
        </ul>

        <Reveal delay={0.1} className="mt-12 rounded-xl border border-ink-100 bg-paper p-6 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ember-700">
                Presentation types
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {PRESENTATION_TYPES.map((type) => (
                  <span
                    key={type}
                    className="rounded-full border border-ink-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-700"
                  >
                    {type}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ember-700">Visual styles</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {VISUAL_STYLES.map((style) => (
                  <span
                    key={style}
                    className="rounded-full border border-ink-950 bg-ink-950 px-3 py-1.5 text-sm font-medium text-white"
                  >
                    {style}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
