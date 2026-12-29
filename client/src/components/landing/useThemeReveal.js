import { useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useAppearance } from '../ui/Appearance.jsx';

// Keep the two palettes intact. Only the clipping edge moves between them.
export default function useThemeReveal() {
  const [mode, update, dark] = useAppearance();
  const active = useRef(null);

  useLayoutEffect(() => {
    // Also cover OS changes and settings synced from another tab. Resolve the
    // new colors together before restoring ordinary hover/press transitions.
    const root = document.documentElement;
    root.dataset.forgePalette = '';
    const frame = requestAnimationFrame(() => {
      getComputedStyle(document.body).backgroundColor;
      delete root.dataset.forgePalette;
    });
    return () => {
      cancelAnimationFrame(frame);
      delete root.dataset.forgePalette;
    };
  }, [mode, dark]);

  useLayoutEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const skip = () => active.current?.transition.skipTransition();
    preference.addEventListener('change', skip);
    window.addEventListener('resize', skip);
    window.addEventListener('scroll', skip, { passive: true });
    return () => {
      preference.removeEventListener('change', skip);
      window.removeEventListener('resize', skip);
      window.removeEventListener('scroll', skip);
      skip();
      active.current = null;
      clearReveal();
    };
  }, []);

  function toggle(event) {
    const pending = active.current;
    const next = (pending ? pending.next === 'dark' : dark) ? 'light' : 'dark';
    // Supersede a pending snapshot as well as a running animation. A skipped
    // view transition still runs its update callback.
    if (pending) {
      pending.transition.skipTransition();
      active.current = null;
      clearReveal();
      update(next);
      return;
    }
    if (!document.startViewTransition || document.hidden ||
        matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !CSS.supports('clip-path', 'circle(1px at 0 0)')) {
      update(next);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
    const root = document.documentElement;
    root.style.setProperty('--forge-origin', `${x}px ${y}px`);
    root.style.setProperty('--forge-radius', `${radius}px`);
    root.dataset.forgeReveal = '';
    try {
      const transition = document.startViewTransition(() => {
        if (active.current?.transition === transition) flushSync(() => update(next));
      });
      active.current = { transition, next };
      transition.ready.catch(() => {}); // Normal on interruption or a skipped snapshot.
      const finish = () => {
        if (active.current?.transition !== transition) return;
        active.current = null;
        clearReveal();
      };
      transition.finished.then(finish, finish);
    } catch {
      clearReveal();
      update(next);
    }
  }

  return [dark, toggle];
}

function clearReveal() {
  const root = document.documentElement;
  delete root.dataset.forgeReveal;
  root.style.removeProperty('--forge-origin');
  root.style.removeProperty('--forge-radius');
}
