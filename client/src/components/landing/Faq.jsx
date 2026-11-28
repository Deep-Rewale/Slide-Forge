import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Container from '../ui/Container.jsx';
import SectionHeading from '../ui/SectionHeading.jsx';
import Reveal from './Reveal.jsx';

const FAQS = [
  {
    question: 'Which files can I upload?',
    answer:
      'PDF, DOCX, XLSX, CSV, PPTX, TXT and images (PNG, JPG, WebP and GIF). You can upload several files at once — each one is identified by type, parsed and merged into a single document model before planning begins.',
  },
  {
    question: 'Is the PowerPoint really editable?',
    answer:
      'Yes. SlideForge builds native PowerPoint elements — text boxes, tables, charts and shapes — so you can restyle anything in PowerPoint, Keynote or Google Slides. Nothing is flattened into a single image.',
  },
  {
    question: 'How does source verification work?',
    answer:
      'Every extracted fact keeps its provenance: file id, file name and a precise location such as a PDF page or a spreadsheet sheet and cell. Content is labelled as a source fact, an AI summary or an AI recommendation, so evidence is never mixed up with interpretation.',
  },
  {
    question: 'Can I change the deck after it is generated?',
    answer:
      'Yes. You can preview every slide as a thumbnail, edit slide titles and body copy, regenerate an individual slide, generate speaker notes, and then download the finished .pptx.',
  },
  {
    question: 'Which presentation types and styles are supported?',
    answer:
      'Nine presentation types — business, academic, research, sales, pitch deck, training, marketing, report and general — paired with eight visual styles: professional, minimal, modern, corporate, academic, creative, dark and clean.',
  },
  {
    question: 'Are my files private?',
    answer:
      'Files are stored server-side and tied to your account. They are only read to extract and plan your presentation, and are never exposed publicly.',
  },
];

function FaqItem({ item, isOpen, onToggle, index }) {
  const panelId = `faq-panel-${index}`;
  const buttonId = `faq-button-${index}`;

  return (
    <div className="border-b border-ink-100">
      <h3>
        <button
          type="button"
          id={buttonId}
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-6 py-5 text-left transition-colors hover:text-ink-500"
        >
          <span className="text-[15px] font-semibold text-ink-950">{item.question}</span>
          <span
            aria-hidden="true"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
              isOpen ? 'rotate-45 border-ink-950 bg-ink-950 text-white' : 'border-ink-200 text-ink-500'
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
          </span>
        </button>
      </h3>

      <AnimatePresence initial={false}>
        {isOpen ? (
          <motion.div
            id={panelId}
            role="region"
            aria-labelledby={buttonId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <p className="max-w-3xl pb-5 pr-10 text-sm leading-relaxed text-ink-500">{item.answer}</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export default function Faq() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="faq" className="border-b border-ink-100 bg-white">
      <Container className="py-16 sm:py-20 lg:py-24">
        <Reveal>
          <SectionHeading
            eyebrow="FAQ"
            title="Questions, answered plainly"
            description="The short version of how SlideForge works and what you get at the end."
          />
        </Reveal>

        <Reveal delay={0.08} className="mx-auto mt-12 max-w-3xl">
          <div className="border-t border-ink-100">
            {FAQS.map((item, index) => (
              <FaqItem
                key={item.question}
                item={item}
                index={index}
                isOpen={openIndex === index}
                onToggle={() => setOpenIndex((current) => (current === index ? -1 : index))}
              />
            ))}
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
