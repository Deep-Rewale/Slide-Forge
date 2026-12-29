import { useEffect } from 'react';

const clamp = (value) => Math.max(0, Math.min(1, value));
const segment = (progress, start, end) => clamp((progress - start) / (end - start));

export default function useDeckRibbon(trackRef, stageRef, gridRef) {
  useEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    const grid = gridRef.current;
    const canvas = stage.querySelector('canvas');
    const section = track.closest('section');
    const preference = window.matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 530px)');
    const systemPalette = window.matchMedia('(prefers-color-scheme: dark)');
    const sources = Array.from(section.querySelectorAll('.forge-gallery-grid .forge-slide'));
    const cards = sources.map(source => source.closest('.forge-deck-card'));
    const targets = sources.slice(0, 6);
    let alive = true;
    let closeBy = !window.IntersectionObserver;
    let loading = false;
    let unavailable = false;
    let active = false;
    let renderer;
    let frame = 0;
    let resizeFrame = 0;
    let progress = 0;
    let previous = -1;
    let measured = false;
    let inset = 0;
    let travel = 1;
    let lastPaint = 0;

    function updatePalette() {
      if (!renderer) return;
      const dark = getComputedStyle(section).colorScheme === 'dark';
      const colors = cards.map(card => {
        const styles = getComputedStyle(card);
        return { paper: styles.backgroundColor, accent: styles.color };
      });
      renderer.setPalette(colors, dark);
      // Update a visible reel before the appearance transition takes its snapshot.
      if (previous >= 0 && !document.hidden && track.dataset.gridReady !== 'true') renderer.draw(previous);
      else measured = true;
    }

    function measure() {
      resizeFrame = 0;
      if (!active) return;
      inset = parseFloat(getComputedStyle(stage).top) || 0;
      const bounds = grid.getBoundingClientRect();
      // Leave room for every row, even when a landscape screen is shorter than the grid.
      track.style.setProperty('--reel-grid-height', `${bounds.height}px`);
      travel = Math.max(1, track.getBoundingClientRect().height - bounds.height);
      const slots = targets.map((source) => {
        const { x, y, width, height } = source.getBoundingClientRect();
        return { x: x - bounds.x, y: y - bounds.y, width, height };
      });
      renderer.resize(stage.clientWidth, stage.clientHeight, slots);
      measured = true;
      wake();
    }

    // A breakpoint change can resize the grid and the Lenis scroll root in
    // one delivery. Commit the new sticky height outside ResizeObserver.
    function queueMeasure() {
      if (active && !resizeFrame) resizeFrame = requestAnimationFrame(measure);
    }

    function paint(now) {
      frame = 0;
      if (!active || document.hidden) return;
      const rect = track.getBoundingClientRect();
      const target = clamp((inset - rect.top) / travel);
      const elapsed = Math.min(now - lastPaint, 50);
      lastPaint = now;
      if (rect.top >= window.innerHeight || rect.bottom < 0 || rect.top + travel < 0 || grid.contains(document.activeElement)) {
        progress = target;
      } else {
        progress += (target - progress) * (1 - Math.exp(-elapsed / 72));
        if (Math.abs(target - progress) < .0005) progress = target;
      }
      if (measured || previous !== progress) {
        const gridAlpha = segment(progress, .76, .84);
        track.style.setProperty('--reel-progress', progress);
        track.style.setProperty('--reel-run', `${-12 + 24 * segment(progress, 0, .6)}%`);
        track.style.setProperty('--reel-intro', 1 - segment(progress, 0, .16));
        track.style.setProperty('--reel-title', segment(progress, .16, .25) * (1 - segment(progress, .4, .48)));
        track.style.setProperty('--reel-chrome', 1 - segment(progress, .55, .7));
        track.style.setProperty('--reel-grid', gridAlpha);
        const ready = gridAlpha === 1;
        if ((track.dataset.gridReady === 'true') !== ready) track.dataset.gridReady = String(ready);
        if (!ready) renderer.draw(progress);
        previous = progress;
        measured = false;
      }
      if (progress !== target) wake();
    }

    function wake() {
      if (active && !frame && !document.hidden) frame = requestAnimationFrame(paint);
    }

    function disable() {
      active = false;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
      resizeFrame = 0;
      frame = 0;
      delete track.dataset.ribbon;
      delete track.dataset.gridReady;
      track.removeAttribute('style');
      renderer?.dispose();
      renderer = undefined;
      progress = 0;
      previous = -1;
    }

    // Native anchors measure once. Don't insert sticky space above the
    // destination while passing through, including during an async GPU load.
    function passingThrough() {
      const target = document.querySelector('[data-landing-destination]');
      return target && (section.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING);
    }

    async function prepare() {
      if (!alive || unavailable || loading || !closeBy || !preference.matches || active || document.hidden ||
        window.location.hash === '#example-decks' || passingThrough() || grid.contains(document.activeElement) ||
        track.getBoundingClientRect().top < -40) return;
      loading = true;
      try {
        const { createDeckRibbon } = await import('./deckRibbonRenderer.js');
        if (!alive || !preference.matches) return;
        const next = await createDeckRibbon(canvas, sources);
        if (!next) {
          unavailable = true;
          return;
        }
        if (!alive || unavailable || !preference.matches || window.location.hash === '#example-decks' || passingThrough() ||
          grid.contains(document.activeElement) || track.getBoundingClientRect().top < -40) {
          next.dispose();
          return;
        }
        renderer = next;
        active = true;
        track.dataset.ribbon = 'active';
        updatePalette();
        measure();
      } catch {
        unavailable = true;
        disable();
      } finally {
        loading = false;
      }
    }

    function onScroll() {
      if (active) wake();
      else prepare();
    }

    function onPreference() {
      if (preference.matches) prepare();
      else disable();
    }

    function onAnchor() {
      if (!active || window.location.hash !== '#example-decks') return;
      // A direct gallery link bypasses the scroll-driven reveal even if the
      // ribbon already mounted. Re-align after removing its sticky space.
      disable();
      grid.scrollIntoView({ behavior: 'instant', block: 'start' });
    }

    function onFocus(event) {
      if (!active || track.dataset.gridReady === 'true' || !event.target.matches(':focus-visible')) return;
      // A keyboard user can tab directly to the sticky grid before the reveal.
      const top = window.scrollY + track.getBoundingClientRect().top - inset + travel;
      window.scrollTo({ top: Math.ceil(top), behavior: 'instant' });
      event.target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      wake();
    }

    function lost(event) {
      event.preventDefault();
      unavailable = true;
      disable();
    }

    const near = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      closeBy = entry.isIntersecting;
      if (closeBy) prepare();
    }, { rootMargin: '0px 0px 320px 0px' });
    const size = window.ResizeObserver && new ResizeObserver(queueMeasure);
    const appearance = new MutationObserver(updatePalette);
    appearance.observe(document.documentElement, { attributes: true, attributeFilter: ['data-appearance'] });
    near?.observe(track);
    size?.observe(grid);
    grid.addEventListener('focusin', onFocus);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', queueMeasure, { passive: true });
    window.addEventListener('hashchange', onAnchor);
    canvas.addEventListener('webglcontextlost', lost);
    document.addEventListener('visibilitychange', onScroll);
    preference.addEventListener('change', onPreference);
    systemPalette.addEventListener('change', updatePalette);
    prepare();
    return () => {
      alive = false;
      disable();
      near?.disconnect();
      size?.disconnect();
      appearance.disconnect();
      grid.removeEventListener('focusin', onFocus);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', queueMeasure);
      window.removeEventListener('hashchange', onAnchor);
      canvas.removeEventListener('webglcontextlost', lost);
      document.removeEventListener('visibilitychange', onScroll);
      preference.removeEventListener('change', onPreference);
      systemPalette.removeEventListener('change', updatePalette);
    };
  }, [trackRef, stageRef, gridRef]);
}
