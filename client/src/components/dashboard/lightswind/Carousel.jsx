// Adapted from Lightswind Carousel (MIT; see LICENSE).
import { createContext, useContext, useEffect, useId, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';

const CarouselContext = createContext(null);
export const useCarousel = () => useContext(CarouselContext);

function read(api) {
  return { selected: api.selectedScrollSnap(), previous: api.canScrollPrev(), next: api.canScrollNext() };
}

export function Carousel({ label, className, options, children }) {
  const [viewport, api] = useEmblaCarousel(options);
  const reduced = useReducedMotion();
  const id = useId();
  const [state, setState] = useState({ selected: options?.startIndex ?? 0, previous: false, next: false });
  useEffect(() => {
    if (!api) return;
    const update = () => setState(read(api));
    api.on('select', update).on('reInit', update);
    update();
    return () => { api.off('select', update).off('reInit', update); };
  }, [api]);

  const go = (index) => {
    if (api) api.scrollTo(index, !!reduced || Math.abs(api.selectedScrollSnap() - index) > 1);
  };
  const step = (direction) => direction < 0 ? api?.scrollPrev(!!reduced) : api?.scrollNext(!!reduced);
  return <CarouselContext.Provider value={{ id, viewport, go, step, ...state }}>
    <div className={className} role="region" aria-roledescription="carousel" aria-label={label}
      onKeyDown={(event) => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          event.target.closest('input, select, textarea, [contenteditable]')) return;
        if (event.key === 'ArrowLeft') step(-1);
        else if (event.key === 'ArrowRight') step(1);
        else if (event.key === 'Home') go(0);
        else if (event.key === 'End' && api) go(api.scrollSnapList().length - 1);
        else return;
        event.preventDefault();
      }}>
      {children}
    </div>
  </CarouselContext.Provider>;
}

export function CarouselContent({ children, label }) {
  const { id, viewport } = useCarousel();
  return <div id={id} ref={viewport} className="db-theme-viewport" tabIndex={label ? 0 : undefined} aria-label={label}>
    <div className="db-theme-track">{children}</div>
  </div>;
}

export function CarouselItem({ children, label, hidden }) {
  return <div className="db-theme-slide" role="group" aria-roledescription="slide" aria-label={label}
    aria-hidden={hidden || undefined}>{children}</div>;
}

export function CarouselArrow({ direction, label }) {
  const { id, previous, next, step } = useCarousel();
  const available = direction < 0 ? previous : next;
  const Arrow = direction < 0 ? ArrowLeft : ArrowRight;
  return <button className="db-theme-icon" type="button" aria-label={label} aria-controls={id}
    aria-disabled={!available} onClick={() => { if (available) step(direction); }}>
    <Arrow size={17} aria-hidden="true" />
  </button>;
}
