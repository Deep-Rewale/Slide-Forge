import { useState } from 'react';
import './faq.css';

const questions = [
  ['Which files can I upload?', 'PDF, DOCX, XLSX, CSV, PPTX, TXT, PNG, JPG/JPEG and WebP. Upload several files together, then choose which ones to use.'],
  ['Is the PowerPoint editable?', 'Yes. Edit native PowerPoint text boxes, tables, charts and shapes after downloading. Pictures stay as images.'],
  ['How do I check the sources?', 'Follow a reference to the original PDF page or spreadsheet cell. Check AI summaries and suggestions against that source.'],
  ['Can I edit before export?', 'Yes. Change layouts, text, data or speaker notes, or regenerate one slide. Run the Quality inspector on the saved deck before downloading.'],
  ['What styles can I use?', 'Compare 14 themes in the gallery. You can plan business, academic, research, sales, pitch, training, marketing, report and general presentations.'],
  ['Are my files public?', 'No. Uploaded files and projects are tied to your account. Sign in to access and work with them.'],
];

export default function Faq() {
  const [active, setActive] = useState(0);
  return (
    <section id="faq" tabIndex={-1} className="forge-faq" aria-labelledby="forge-faq-title">
      <div className="forge-faq-content forge-container">
        <h2 id="forge-faq-title">Frequently asked questions</h2>
        <div className="forge-faq-list">
          {questions.map(([question, answer], index) => {
            const open = active === index;
            return (
              <div className="forge-faq-row" key={question}>
                <h3>
                  <button type="button" id={`forge-question-${index}`} aria-expanded={open} aria-controls={`forge-answer-${index}`}
                    onClick={() => setActive((current) => current === index ? null : index)}>
                    {question}
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                      <path d="M4 12h16" />
                      <path d="M12 4v16" />
                    </svg>
                  </button>
                </h3>
                <div className="forge-faq-answer" id={`forge-answer-${index}`} role="region"
                  aria-labelledby={`forge-question-${index}`} aria-hidden={!open} inert={!open}>
                  <div><p>{answer}</p></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
