import Container from '../ui/Container.jsx';
import Reveal from './Reveal.jsx';

const FORMATS = [
  { ext: 'PDF', description: 'Reports, papers, exports' },
  { ext: 'DOCX', description: 'Docs and briefs' },
  { ext: 'XLSX', description: 'Workbooks and models' },
  { ext: 'CSV', description: 'Raw data extracts' },
  { ext: 'PPTX', description: 'Existing decks' },
  { ext: 'TXT', description: 'Notes and transcripts' },
  { ext: 'PNG/JPG', description: 'Screenshots and scans' },
];

/** Compact strip directly under the hero listing accepted inputs. */
export default function SupportedFiles() {
  return (
    <section id="supported-files" className="border-b border-ink-100 bg-white">
      <Container className="py-10 sm:py-12">
        <Reveal className="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ember-700">Supported inputs</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-500">
              Upload one file or a whole folder's worth — the parser identifies each type and normalizes
              everything into one internal document model.
            </p>
          </div>

          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {FORMATS.map((format) => (
              <li
                key={format.ext}
                className="group rounded-lg border border-ink-100 bg-paper px-3 py-2.5 text-center transition-colors hover:border-ink-200 hover:bg-white"
              >
                <p className="font-mono text-xs font-semibold text-ink-950">{format.ext}</p>
                <p className="mt-1 hidden text-[11px] leading-tight text-ink-400 sm:block">{format.description}</p>
              </li>
            ))}
          </ul>
        </Reveal>
      </Container>
    </section>
  );
}
