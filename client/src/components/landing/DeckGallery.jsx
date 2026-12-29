import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, Plus, X } from 'lucide-react';
import { examples } from './landingContent.js';
import SlideSample from './SlideSample.jsx';
import useDeckRibbon from './useDeckRibbon.js';
import './galleryMotion.css';
import './deckRibbon.css';

// Aceternity's Card Spotlight and Following Pointer share card-local coordinates.
// https://ui.aceternity.com/components/card-spotlight
// https://ui.aceternity.com/components/following-pointer
function moveCardPointer({ currentTarget, clientX, clientY, pointerType }) {
  if (pointerType !== 'mouse' || !matchMedia('(any-hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
  const { left, top } = currentTarget.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  currentTarget.style.setProperty('--deck-spotlight-x', `${clientX - left}px`);
  currentTarget.style.setProperty('--deck-spotlight-y', `${clientY - top}px`);
  currentTarget.toggleAttribute('data-pointer-left', clientWidth - clientX < 120);
  currentTarget.toggleAttribute('data-pointer-up', clientHeight - clientY < 52);
  currentTarget.dataset.spotlight = '';
}

function hideCardPointer({ currentTarget }) {
  // Let the mask and follower fade out at their last position.
  delete currentTarget.dataset.spotlight;
}

const deckNumber = (number) => String(number).padStart(2, '0');

function expandThumbnail(modal, from) {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  if (!motion.matches || !from?.width || from.bottom <= 0 || from.top >= innerHeight ||
      modal.scrollHeight > modal.clientHeight + 1) return;

  const artwork = modal.querySelector('.forge-detail-slide');
  if (!artwork?.animate) return;
  const to = artwork.getBoundingClientRect();
  if (!to.width || !to.height) return;

  // Animate the actual artwork in the native dialog. Leave room for it to
  // travel outside the dialog bounds while scaled to the original thumbnail.
  modal.dataset.deckFlight = '';
  const flight = artwork.animate([
    { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` },
    { transform: 'none' },
  ], { duration: 460, easing: getComputedStyle(modal).getPropertyValue('--motion-ease').trim() });

  function stop() {
    delete modal.dataset.deckFlight;
    flight.cancel();
    motion.removeEventListener('change', stop);
    window.removeEventListener('resize', stop);
  }
  flight.finished.then(stop, () => {});
  motion.addEventListener('change', stop);
  window.addEventListener('resize', stop);
  return stop;
}

function ExampleGrid({ items, more = false, onOpen }) {
  return (
    <>
      <div className="forge-gallery-index">{more ? 'More examples' : 'Featured decks'}</div>
      <ul className="forge-gallery-grid" role="list" aria-label={more ? 'More presentation examples' : 'Featured presentation examples'}>
        {items.map(example => (
          <li key={example.title}>
            <button className="forge-deck-card" type="button" onClick={(event) => onOpen(event, example)}
              aria-label={`Preview ${example.title}`} aria-haspopup="dialog" data-deck-tone={example.tone}
              onPointerEnter={moveCardPointer} onPointerMove={moveCardPointer}
              onPointerLeave={hideCardPointer} onPointerCancel={hideCardPointer}>
              <span className="forge-deck-media">
                <SlideSample example={example} />
              </span>
              <span className="forge-deck-arrow" aria-hidden="true"><ArrowUpRight /><Plus /></span>
              <span className="forge-deck-pointer" aria-hidden="true">
                <svg viewBox="0 0 16 16" fill="currentColor" strokeWidth="1">
                  <path d="M14.082 2.182a.5.5 0 0 1 .103.557L8.528 15.467a.5.5 0 0 1-.917-.007L5.57 10.694.803 8.652a.5.5 0 0 1-.006-.916l12.728-5.657a.5.5 0 0 1 .556.103z" />
                </svg>
                <span>Preview deck</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function DeckGallery() {
  const [selected, setSelected] = useState(null);
  const [slide, setSlide] = useState(0);
  const dialog = useRef(null);
  const touchStart = useRef(null);
  const origin = useRef(null);
  const track = useRef(null);
  const stage = useRef(null);
  const grid = useRef(null);
  useDeckRibbon(track, stage, grid);

  useLayoutEffect(() => {
    if (!selected) return;
    const modal = dialog.current;
    const from = origin.current?.querySelector('.forge-deck-media')?.getBoundingClientRect();
    modal.toggleAttribute('data-gutter', window.innerWidth > document.documentElement.clientWidth);
    modal.showModal();
    modal.scrollTop = 0;
    return expandThumbnail(modal, from);
  }, [selected]);

  function open(event, example) {
    hideCardPointer(event);
    origin.current = event.currentTarget;
    setSlide(0);
    setSelected(example);
  }

  function navigateSlide(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'ArrowRight' ? 1 : 0;
    setSlide(next);
    if (event.target.hasAttribute('aria-pressed')) {
      event.currentTarget.querySelectorAll('[aria-pressed]')[next].focus();
    }
  }

  function finishSwipe(event) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || event.touches.length) return;
    const end = event.changedTouches[0];
    const distance = end.clientX - start.clientX;
    if (Math.abs(distance) > Math.max(40, Math.abs(end.clientY - start.clientY) * 1.5)) {
      setSlide(distance < 0 ? 1 : 0);
    }
  }

  return (
    <section className="forge-gallery" id="examples" tabIndex={-1} aria-labelledby="forge-gallery-heading">
      <div className="forge-gallery-heading forge-container">
        <h2 id="forge-gallery-heading">Presentation examples</h2>
        <div className="forge-gallery-intro">
          <p>Open a sample deck to compare its first slide with the outline.</p>
          <a href="#example-decks">Browse all decks <ArrowDown size={16} aria-hidden="true" /></a>
        </div>
      </div>
      <div className="forge-ribbon-track" ref={track}>
        <div className="forge-ribbon-stage" ref={stage} aria-hidden="true">
          <div className="forge-ribbon-glow" />
          <div className="forge-ribbon-cross"><span>+</span></div>
          <div className="forge-ribbon-headline"><span>Presentation</span><span>examples.</span></div>
          <p className="forge-ribbon-caption">Source files, shaped into slides</p>
          <div className="forge-ribbon-rule" />
          <canvas className="forge-ribbon-canvas" />
          <div className="forge-ribbon-index forge-container"><span>SlideForge / Deck reel</span><i /><span>Scroll to explore</span></div>
        </div>
        <div className="forge-gallery-grid-frame" id="example-decks" tabIndex={-1} ref={grid}>
          <ExampleGrid items={examples.slice(0, 6)} onOpen={open} />
        </div>
      </div>
      <div className="forge-gallery-extra">
        <ExampleGrid items={examples.slice(6)} more onOpen={open} />
      </div>
      <dialog className="forge-deck-dialog" ref={dialog} aria-labelledby="forge-deck-dialog-heading" data-deck-tone={selected?.tone} data-lenis-prevent
        onKeyDown={navigateSlide}
        onClose={() => {
          setSelected(null);
          origin.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        {selected && (
          <div className="forge-deck-dialog-inner">
            <button className="forge-deck-close" type="button" onClick={() => dialog.current.close()} aria-label="Close preview">
              <X size={18} aria-hidden="true" />
            </button>
            <p className="forge-deck-label"><span>Sample deck</span><span>{selected.type}</span></p>
            <div className="forge-deck-detail-grid">
              <div className="forge-detail-slide"
                onTouchStart={event => { touchStart.current = event.touches.length === 1 ? event.touches[0] : null; }}
                onTouchCancel={() => { touchStart.current = null; }} onTouchEnd={finishSwipe}>
                <SlideSample example={selected} page={slide} />
              </div>
              <div className="forge-deck-detail-copy">
                <h3 id="forge-deck-dialog-heading">{selected.title}</h3>
                <p aria-live="polite" aria-atomic="true">
                  <span aria-hidden={slide !== 0}>
                    {selected.lines.join('. ')}
                    {selected.values && <span className="sr-only"> {selected.labels.map((label, i) => `${label}: ${selected.values[i]}`).join(', ')}</span>}
                  </span>
                  <span aria-hidden={slide !== 1}>Outline &amp; next steps: context, key findings and recommendations.</span>
                </p>
                <div role="group" aria-label="Example slides" data-slide={slide}>
                  {['Preview', 'Outline'].map((label, index) => (
                    <button key={label} type="button" onClick={() => setSlide(index)} aria-pressed={slide === index}>
                      <span className="forge-deck-slide-index" aria-hidden="true">{deckNumber(index + 1)}</span>{label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
