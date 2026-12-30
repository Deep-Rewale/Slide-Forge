// Adapted from Lightswind Hover Card (MIT; see LICENSE).
import { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useIsPresent } from 'framer-motion';

const HoverCardContext = createContext(null);

export function HoverCard({ children, open, onOpenChange, reduced }) {
  const anchor = useRef(null);
  const timer = useRef(null);

  function schedule(next, delay) {
    clearTimeout(timer.current);
    if (next === open) return;
    timer.current = setTimeout(() => onOpenChange(next), delay);
  }

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event) => {
      if (event?.target instanceof Element && event.target.closest('[role=tooltip]')) return;
      clearTimeout(timer.current);
      onOpenChange(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) dismiss();
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', dismiss, { capture: true });
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', dismiss, { capture: true });
      window.removeEventListener('resize', dismiss);
    };
  }, [open, onOpenChange]);

  return <HoverCardContext.Provider value={{ open, anchor, reduced, schedule }}>
    {children}
  </HoverCardContext.Provider>;
}

export function HoverCardTrigger({ children }) {
  const { anchor, open, schedule } = useContext(HoverCardContext);
  return <div className="db-hover-trigger" ref={anchor}
    onPointerEnter={(event) => { if (event.pointerType === 'mouse') schedule(true, 180); }}
    onPointerLeave={(event) => {
      if (event.pointerType === 'mouse' && !event.currentTarget.querySelector(':focus-visible')) schedule(false, 140);
    }}
    onFocus={(event) => { if (event.target.matches(':focus-visible')) schedule(true, 180); }}
    onBlur={() => schedule(false, 0)}
    onClick={() => schedule(false, 0)}>
    {children(open)}
  </div>;
}

function Popup({ id, children, anchor, reduced, schedule }) {
  const popup = useRef(null);
  const present = useIsPresent();
  useLayoutEffect(() => {
    const node = popup.current;
    const place = () => {
      const rect = anchor.current.getBoundingClientRect();
      const gap = 8;
      const width = node.offsetWidth;
      const left = Math.min(innerWidth - width - gap, Math.max(gap, rect.left + (rect.width - width) / 2));
      const below = innerHeight - rect.bottom - gap * 2;
      const above = rect.top - gap * 2;
      const useBelow = below >= node.scrollHeight || below >= above;
      node.style.maxHeight = `${Math.max(0, useBelow ? below : above)}px`;
      const top = useBelow ? rect.bottom + gap : rect.top - node.offsetHeight - gap;
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(node);
    return () => observer.disconnect();
  }, [anchor]);

  return <motion.div ref={popup} role={present ? 'tooltip' : undefined} id={id} className="db-card-tooltip" inert={!present}
    initial={reduced ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }}
    exit={reduced ? undefined : { opacity: 0, y: 3 }} transition={{ duration: 0.16 }}
    onPointerEnter={() => schedule(true, 0)} onPointerLeave={() => schedule(false, 140)}>
    {children}
  </motion.div>;
}

export function HoverCardContent({ id, children }) {
  const { open, anchor, reduced, schedule } = useContext(HoverCardContext);
  const dashboard = anchor.current?.closest('[data-dashboard]');
  return dashboard && createPortal(<AnimatePresence>
    {open && <Popup id={id} anchor={anchor} reduced={reduced} schedule={schedule}>{children}</Popup>}
  </AnimatePresence>, dashboard);
}
