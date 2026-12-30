import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

export const documentScrollKeys = new Set([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown']);

export default function PageScroll() {
  const { pathname, hash, search } = useLocation();
  const workspaceView = pathname.startsWith('/presentations/') ? new URLSearchParams(search).get('view') : null;
  const scroller = useRef(null);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: no-preference) and (any-pointer: fine)');
    let disposed = false;

    function disable() {
      scroller.current?.destroy();
      scroller.current = null;
    }

    async function update() {
      if (!preference.matches) {
        disable();
        return;
      }
      try {
        const { createPageScroller } = await import('./pageScroller.js');
        if (!disposed && preference.matches && !scroller.current) scroller.current = createPageScroller();
      } catch {
        // Native scrolling remains available if the optional chunk fails.
      }
    }

    const reset = () => scroller.current?.reset();
    const onKey = event => {
      if (documentScrollKeys.has(event.key)) reset();
    };
    const onAnchor = event => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const anchor = event.target instanceof Element && event.target.closest('a[href^="#"]');
      if (anchor) reset();
    };

    update();
    preference.addEventListener('change', update);
    window.addEventListener('click', onAnchor);
    window.addEventListener('popstate', reset);
    window.addEventListener('hashchange', reset);
    window.addEventListener('keydown', onKey, true);
    return () => {
      disposed = true;
      disable();
      preference.removeEventListener('change', update);
      window.removeEventListener('click', onAnchor);
      window.removeEventListener('popstate', reset);
      window.removeEventListener('hashchange', reset);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  useEffect(() => {
    scroller.current?.reset();
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash, workspaceView]);

  return null;
}
