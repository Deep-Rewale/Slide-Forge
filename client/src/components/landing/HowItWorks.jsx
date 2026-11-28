import Container from '../ui/Container.jsx';
import SectionHeading from '../ui/SectionHeading.jsx';
import Reveal from './Reveal.jsx';

const STEPS = [
  {
    title: 'Upload',
    description: 'Drop in PDFs, documents, spreadsheets or images — validated, sanitized and stored safely.',
  },
  {
    title: 'Extract',
    description: 'Each parser pulls text, tables, structure and page or cell references into a common document model.',
  },
  {
    title: 'Plan',
    description: 'AI reads the normalized content and drafts a structured slide plan — before any PPTX exists.',
  },
  {
    title: 'Generate',
    description: 'The engine builds native, editable PowerPoint elements: text, tables, charts and shapes.',
  },
  {
    title: 'Refine',
    description: 'Preview every slide, edit copy, regenerate individual slides and add speaker notes.',
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="border-b border-ink-100 bg-paper">
      <Container className="py-16 sm:py-20 lg:py-24">
        <Reveal>
          <SectionHeading
            eyebrow="How it works"
            title="A transformation engine, not a chat box"
            description="Five deterministic stages take raw files to a finished deck. AI does the reading and the planning — the engine does the rest."
          />
        </Reveal>

        <ol className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative h-full rounded-xl border border-ink-100 bg-white p-5">
              <Reveal delay={index * 0.07} className="h-full">
                <span className="font-mono text-xs font-semibold text-ember-700">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-3 text-base font-semibold text-ink-950">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-500">{step.description}</p>
                {index < STEPS.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="absolute -right-3.5 top-1/2 hidden h-px w-3 bg-ink-200 lg:block"
                  />
                ) : null}
              </Reveal>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
