import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import useShowcaseScroll from './useShowcaseScroll.js';
import './showcase.css';

const examples = [
  { id: 'business', category: 'Business Update', title: 'Quarterly operations',
    description: 'A chart of completed service visits across four quarters.' },
  { id: 'research', category: 'Research Report', title: 'Grassland recovery',
    description: 'Five years of field observations, alongside a photograph of sunlit hills.' },
  { id: 'pitch', category: 'Pitch Deck', title: 'Shoreline energy',
    description: 'An opening slide for a distributed energy grid for coastal towns.' },
  { id: 'marketing', category: 'Marketing Strategy', title: 'Daybreak campaign',
    description: 'An outdoor campaign proposal alongside an orange, geometric illustration.' },
  { id: 'product', category: 'Product Presentation', title: 'Meet Halo',
    description: 'A product introduction for an indigo desk light.' },
];
const firstPreview = { id: 0, index: 1, enterFrom: null, status: 'shown' };
const editorImages = import.meta.glob('./assets/hero/editor-*.webp', { eager: true, import: 'default', query: '?url' });
const slideImages = import.meta.glob('./assets/hero/slide-*.webp', { eager: true, import: 'default', query: '?url' });

function PreviewLayer({ preview, selected, setStatus }) {
  const layer = useRef(null);
  const { id, index, enterFrom, status } = preview;
  const example = examples[index];

  useLayoutEffect(() => {
    if (!enterFrom) return;
    const element = layer.current;
    const image = element.querySelector('img');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let animation;
    let started = false;
    let mounted = true;

    async function reveal() {
      try { await image.decode(); } catch { return; }
      if (!mounted || started) return;
      started = true;
      if (reduced.matches || !element.animate) {
        setStatus(id, 'shown');
        return;
      }
      const edge = enterFrom === 'right' ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)';
      animation = element.animate([
        { clipPath: edge },
        { clipPath: 'inset(0 0 0 0)' },
      ], { duration: 700, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' });
      setStatus(id, 'revealing');
      animation.finished.then(() => {
        if (!mounted) return;
        setStatus(id, 'shown');
        animation.cancel();
      }, () => {});
    }

    function onPreference() {
      if (reduced.matches && animation?.playState === 'running') animation.finish();
    }

    image.addEventListener('load', reveal);
    if (image.complete && image.naturalWidth) reveal();
    reduced.addEventListener('change', onPreference);
    return () => {
      mounted = false;
      animation?.cancel();
      image.removeEventListener('load', reveal);
      reduced.removeEventListener('change', onPreference);
    };
  }, [id, enterFrom, setStatus]);

  return (
    <div ref={layer} className={`showcase-layer${selected ? ' showcase-slide' : ''}`}
      data-status={status} aria-hidden={selected ? undefined : true}>
      <picture>
        <source media="(max-width: 700px)" srcSet={slideImages[`./assets/hero/slide-${example.id}.webp`]} />
        <img src={editorImages[`./assets/hero/editor-${example.id}.webp`]}
          width={1280} height={756} alt={selected ? `${example.title}. ${example.description}` : ''}
          loading="eager" decoding="async" fetchPriority={id === 0 ? 'high' : 'auto'} draggable={false}
          onError={() => setStatus(id, 'error')} />
      </picture>
    </div>
  );
}

export default function PresentationShowcase() {
  const [previews, setPreviews] = useState([firstPreview]);
  const nextId = useRef(0);
  const strip = useRef(null);
  const indicator = useRef(null);
  const stage = useRef(null);
  const current = previews.at(-1);
  const { index, status } = current;
  const example = examples[index];
  useShowcaseScroll(stage);

  const setStatus = useCallback((id, status) => {
    setPreviews(previous => {
      const position = previous.findIndex(preview => preview.id === id);
      if (position < 0 || previous[position].status === 'error') return previous;
      // Once a layer covers the frame, none of the earlier ones can be seen.
      return [
        ...(status === 'shown' ? [] : previous.slice(0, position)),
        { ...previous[position], status },
        ...previous.slice(position + 1),
      ];
    });
  }, []);

  useLayoutEffect(() => {
    const tabs = strip.current;
    const line = indicator.current;
    const tab = tabs.querySelector('[aria-selected="true"]');
    const place = () => {
      line.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth / line.offsetWidth})`;
    };
    place();
    const size = window.ResizeObserver && new ResizeObserver(place);
    size?.observe(tabs);
    for (const item of tabs.querySelectorAll('[role="tab"]')) size?.observe(item);
    return () => size?.disconnect();
  }, [index]);

  function select(button, next, enterFrom = next > index ? 'right' : 'left') {
    if (next !== index) {
      const layer = { id: ++nextId.current, index: next, enterFrom, status: 'loading' };
      // Keep in-progress wipes underneath the new one to avoid a flash back.
      setPreviews(previous => [...previous.filter(item => item.status === 'shown' || item.status === 'revealing'), layer]);
    }
    button.focus({ preventScroll: true });
    // Reveal the label in its strip without shifting the page.
    const tabs = strip.current;
    tabs.scrollLeft = button.offsetLeft - (tabs.clientWidth - button.offsetWidth) / 2;
  }

  function move(event) {
    const count = examples.length;
    const next = { ArrowRight: (index + 1) % count, ArrowLeft: (index + count - 1) % count,
      Home: 0, End: count - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const enterFrom = { ArrowRight: 'right', ArrowLeft: 'left' }[event.key];
    select(event.currentTarget.querySelectorAll('[role="tab"]')[next], next, enterFrom);
  }

  return (
    <div className="forge-showcase" id="hero-preview" tabIndex={-1} role="region" aria-label="SlideForge editor preview">
      <div ref={strip} className="showcase-tabs" role="tablist" aria-label="Presentation previews" onKeyDown={move}>
        <span ref={indicator} className="showcase-indicator" aria-hidden="true" />
        {examples.map(({ id, category }, i) => (
          <button key={id} id={`showcase-${id}`} type="button" role="tab" aria-selected={index === i}
            aria-controls="showcase-preview" tabIndex={index === i ? 0 : -1}
            onClick={event => select(event.currentTarget, i)}>{category}</button>
        ))}
      </div>
      <div ref={stage} className="showcase-stage">
        <div className="showcase-editor">
          <div id="showcase-preview" className="showcase-panel" role="tabpanel" tabIndex={0}
            aria-labelledby={`showcase-${example.id}`} aria-busy={status === 'loading' || status === 'revealing'}>
            {previews.map(preview => (
              <PreviewLayer key={preview.id} preview={preview} selected={preview.id === current.id} setStatus={setStatus} />
            ))}
            {status === 'error' && <p className="showcase-error" role="status">Preview unavailable. Choose another deck.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
