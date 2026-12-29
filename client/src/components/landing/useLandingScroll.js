import { useEffect, useState } from 'react';
import { documentScrollKeys } from '../routing/PageScroll.jsx';

export default function useLandingScroll() {
  const [current, setCurrent] = useState('#landing-main');

  useEffect(() => {
    const panels = [...document.querySelectorAll('#landing-main > section')];
    const landings = new Map();
    let disposed = false;
    let destination;
    let restoring = false;
    let settleTimer;

    function mark(panel) {
      if (panel?.matches('.forge-hero, #supported-files, #landing-main')) setCurrent('#landing-main');
      else setCurrent(panel?.id ? `#${panel.id}` : null);
    }

    // The destination owns the highlight during a jump. Otherwise follow
    // the reading edge without changing the URL or rendering on every frame.
    function followPosition() {
      if (destination) return;
      const edge = Math.min(128, innerHeight - 1);
      mark(panels.find(panel => panel.getBoundingClientRect().bottom > edge));
    }
    const observer = window.IntersectionObserver && new IntersectionObserver(followPosition, {
      rootMargin: '-128px 0px 0px',
    });
    for (const panel of panels) observer?.observe(panel);
    followPosition();
    const initial = document.getElementById(location.hash.slice(1));
    if (initial) landings.set(initial, scrollY);

    function begin(target, history = false) {
      destination = target;
      restoring = history;
      target.dataset.landingDestination = '';
      if (!history) mark(target.closest('section') ?? panels[0]);
      // Same-position clicks may produce neither scroll nor scrollend.
      // Also bound the lifetime of a jump canceled by the browser itself.
      settleTimer = setTimeout(settle, 3000);
      if (!history) onEnd();
    }
    function release() {
      clearTimeout(settleTimer);
      if (!destination) return;
      delete destination.dataset.landingDestination;
      destination = null;
      restoring = false;
      if (!disposed) followPosition();
    }
    function interrupt() {
      if (!destination) return;
      window.scrollTo({ top: scrollY, behavior: 'instant' });
      release();
    }
    function onScroll() {
      if (!observer) followPosition();
      // Long rendering frames aren't a signal that smooth scrolling finished.
      // Prefer the actual completion event wherever it's supported.
      if (!destination || 'onscrollend' in window) return;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 400);
    }
    function settle() {
      onEnd();
      if (destination) release();
    }
    function onEnd() {
      if (!destination) return;
      // A superseded scroll may finish just after the next click.
      const margin = parseFloat(getComputedStyle(destination).scrollMarginTop);
      const error = destination.getBoundingClientRect().top - margin;
      if (Math.abs(error) < 2 || (scrollY === 0 && error < 0)) {
        landings.set(destination, scrollY);
        release();
      } else if (restoring && Math.abs(scrollY - landings.get(destination)) < 2) {
        // Firefox and WebKit can restore an old pixel position after the reel
        // adds sticky space. Only correct an exact prior anchor landing, never
        // a position the reader scrolled to independently.
        destination.scrollIntoView({ behavior: 'instant' });
        release();
      }
    }
    function onAnchor(event) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const anchor = event.target instanceof Element && event.target.closest('a[href^="#"], .forge-nav > a');
      if (!anchor) return;
      release();
      const target = document.getElementById(anchor.hash.slice(1));
      if (!target) return;
      begin(target);
    }
    function onHistory(event) {
      if (destination && location.hash !== `#${destination.id}`) release();
      if (destination || event.type !== 'popstate') return;
      const target = document.getElementById(location.hash.slice(1));
      if (!landings.has(target)) return;
      begin(target, true);
    }
    const onKey = event => {
      if (documentScrollKeys.has(event.key)) interrupt();
    };

    window.addEventListener('popstate', onHistory);
    window.addEventListener('hashchange', onHistory);
    window.addEventListener('click', onAnchor);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scrollend', onEnd);
    window.addEventListener('wheel', interrupt, { passive: true, capture: true });
    window.addEventListener('pointerdown', interrupt, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      disposed = true;
      release();
      observer?.disconnect();
      window.removeEventListener('popstate', onHistory);
      window.removeEventListener('hashchange', onHistory);
      window.removeEventListener('click', onAnchor);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scrollend', onEnd);
      window.removeEventListener('wheel', interrupt, true);
      window.removeEventListener('pointerdown', interrupt, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  return current;
}
