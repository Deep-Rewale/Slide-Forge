import Portfolio9 from '@/components/ui/block-portfolio-9';
import { FileCard } from '@/components/ui/file-card-collections';
import lakePreview from './assets/file-lake.webp';
import { formats } from './landingContent.js';
import Workflow from './Workflow.jsx';

function FileShelf() {
  return (
    <section className="forge-formats" id="supported-files" tabIndex={-1} aria-labelledby="forge-file-title">
      <div className="forge-container">
        <h2 id="forge-file-title">Supported files</h2>
        <ul role="list" aria-label="All supported formats">
          {formats.map(([name, detail, short]) => (
            <li key={name}>
              <FileCard formatFile={name.toLowerCase()} previewSrc={name === 'Images' ? lakePreview : undefined} />
              <span>
                <span className="sr-only">{name}: </span>
                {short ? (
                  <>
                    <span className="hidden xl:inline">{detail}</span>
                    <span className="xl:hidden">{short}</span>
                  </>
                ) : detail}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function ProductTour() {
  return (
    <>
      <FileShelf />
      <Workflow />
      <Portfolio9 />
    </>
  );
}
