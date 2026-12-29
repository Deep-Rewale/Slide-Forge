import { useState } from 'react';
import StudioIcon from './StudioIcon.jsx';
import architecture from '../../assets/architecture.webp';
import './sampleDeck.css';

const pages = ['Form & Space', 'Light and shadow', 'Materials'];

function Sheet({ page }) {
  if (page === 0) return <>
    <img src={architecture} width="1200" height="760" alt="" fetchPriority="high" />
    <span className="sample-kicker">Architecture &nbsp; / &nbsp; Study 01</span>
    <strong>Form<br />&amp; Space</strong>
  </>;
  if (page === 1) return <>
    <span className="sample-kicker">02 &nbsp; / &nbsp; Perspective</span>
    <strong>Light and<br />shadow</strong>
    <svg viewBox="0 0 600 340" fill="none" stroke="currentColor">
      {Array.from({ length: 45 }, (_, i) => <path key={i}
        d={`M-10 ${243+i*3}Q${130+i*2} ${375+i} 340 ${166+i*4}T630 ${159+i*3}`} />)}
    </svg>
  </>;
  return <>
    <span className="sample-kicker">03 &nbsp; / &nbsp; Materials</span>
    <strong>Glass, steel<br />&amp; concrete</strong>
    <img src={architecture} alt="" width="1200" height="760" />
  </>;
}

export default function SampleDeck({ interactive = false }) {
  const [active, setActive] = useState(0);
  function move(by) {
    setActive(index => (index + by + pages.length) % pages.length);
  }
  return (
    <figure className="sample-deck" aria-label="Example architecture presentation">
      <div className="sample-stack" aria-hidden="true">
        {pages.map((title, i) => (
          <div className="sample-sheet" key={title} data-page={i} data-depth={(i - active + pages.length) % pages.length}>
            <Sheet page={i} />
          </div>
        ))}
      </div>
      {interactive && <figcaption>
        <button type="button" aria-label="Previous sample slide" onClick={() => move(-1)}><StudioIcon name="back" /></button>
        <span aria-live="polite" aria-atomic="true">
          <span className="sr-only">{pages[active]}, slide </span>0{active + 1}<span> / 03</span>
        </span>
        <button type="button" aria-label="Next sample slide" onClick={() => move(1)}><StudioIcon name="arrow" /></button>
      </figcaption>}
    </figure>
  );
}
