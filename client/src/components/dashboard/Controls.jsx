import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import StudioIcon from '../ui/StudioIcon.jsx';

const paths = {
  panel: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16',
  menu: 'M3 6h18M3 12h18M3 18h18',
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 14v4q0 2 2 2h12q2 0 2-2v-4',
  more: 'M5 12h.4m6.4 0h.4m6.4 0h.4',
  close: 'm6 6 12 12M6 18 18 6',
  light: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  dark: 'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
  system: 'M5 4h14q2 0 2 2v10H3V6q0-2 2-2ZM12 16v4m-4 0h8',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  sort: 'M8 4v16m-4-4 4 4 4-4m4 4V4m-4 4 4-4 4 4',
  filter: 'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  folderPlus: 'M3 7V4h6l3 3h9v13H3ZM9 13h6m-3-3v6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-9-5v5l3 2',
};

export function Icon({ name, size = 18 }) {
  if (!paths[name]) return <StudioIcon name={name} size={size} />;
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.65} strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}

export function IconButton({ label, icon, ...props }) {
  return <button type="button" className="db-icon" aria-label={label} data-tip={label} {...props}><Icon name={icon} /></button>;
}

export function Dialog({ title, onClose, busy, children, wide = false, drawer = false, className = '' }) {
  const id = useId();
  const ref = useRef(null);
  useLayoutEffect(() => {
    const node = ref.current;
    node.showModal();
    node.querySelector('[data-initial]')?.focus();
    return () => node.close();
  }, []);
  function close() {
    const node = ref.current;
    if (busy || node.querySelector('form[aria-busy="true"]') || node.hasAttribute('data-drawer-closing')) return;
    if (drawer) {
      node.dataset.drawerClosing = '';
      const exit = node.getAnimations().find(animation => animation.animationName === 'db-drawer-out');
      if (exit) {
        const finish = () => { if (node.isConnected) onClose(); };
        exit.finished.then(finish, finish);
        return;
      }
    }
    onClose();
  }
  return <dialog ref={ref} aria-labelledby={id} className={`db-dialog${wide ? ' db-wide' : ''}${drawer ? ' db-drawer' : ''}${className ? ` ${className}` : ''}`}
    onCancel={(event) => {
      if (event.target !== event.currentTarget || event.defaultPrevented) return;
      event.preventDefault();
      close();
    }}>
    <header><h2 id={id}>{title}</h2><IconButton label="Close" icon="close" onClick={close} disabled={busy} /></header>
    {children}
  </dialog>;
}

// Keep the trigger in the normal tab order. Arrow keys rove inside the popup.
export function ActionMenu({ name, actions }) {
  const id = useId();
  const trigger = useRef(null);
  const root = useRef(null);
  const [position, setPosition] = useState(null);
  const items = () => Array.from(root.current.querySelectorAll('[role="menuitem"]'));
  function dismiss() {
    setPosition(null);
    trigger.current.focus({ preventScroll: true });
  }
  function show(last = false) {
    const rect = trigger.current.getBoundingClientRect();
    setPosition({ last, above: innerHeight - rect.bottom < actions.length * 44 + 24 && rect.top > innerHeight / 2 });
  }
  useLayoutEffect(() => {
    if (position) items().at(position.last ? -1 : 0)?.focus({ preventScroll: true });
  }, [position]);
  useEffect(() => {
    if (!position) return;
    const outside = (event) => { if (!root.current.contains(event.target)) setPosition(null); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [position]);
  function onKey(event) {
    const { key } = event;
    if (key === 'Tab') {
      if (position) dismiss();
      return;
    }
    if (!position && !['ArrowUp', 'ArrowDown'].includes(key)) return;
    if (!position) { event.preventDefault(); show(key === 'ArrowUp'); return; }
    const rows = items();
    const current = rows.indexOf(document.activeElement);
    const next = { ArrowUp: current - 1, ArrowDown: current + 1, Home: 0, End: rows.length - 1 }[key];
    if (key === 'Escape') dismiss();
    else if (next !== undefined) rows[(next + rows.length) % rows.length].focus();
    else if (/^[a-z]$/i.test(key)) {
      [...rows.slice(current + 1), ...rows.slice(0, current + 1)].find((row) =>
        row.textContent.toLowerCase().startsWith(key.toLowerCase()))?.focus();
    } else return;
    event.preventDefault();
  }
  return <div ref={root} className="db-menu" onKeyDown={onKey} onBlur={(e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setPosition(null);
  }}>
    <button type="button" className="db-icon" aria-label={`Actions for ${name}`} aria-haspopup="menu"
      ref={trigger} aria-expanded={!!position} aria-controls={position ? id : undefined}
      onClick={() => position ? dismiss() : show()}><Icon name="more" /></button>
    {position && <div id={id} role="menu" aria-label={name} data-above={position.above}>
      {actions.map(({ label, icon, to, run, danger }) => {
        const Item = to ? Link : 'button';
        return <Item key={label} role="menuitem" tabIndex={-1} to={to} className={danger ? 'db-danger' : undefined}
           onClick={() => { dismiss(); run?.(trigger.current); }}><Icon name={icon} size={16} />{label}</Item>;
      })}
    </div>}
  </div>;
}
