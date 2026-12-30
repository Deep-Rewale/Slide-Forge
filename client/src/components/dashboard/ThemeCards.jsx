import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import Button from '../ui/Button.jsx';
import { Icon } from './Controls.jsx';
import { InteractiveCard } from './lightswind/Cards.jsx';
import { Skeleton } from './lightswind/Skeleton.jsx';

export function ThemeImage({ theme, role, label, eager = false }) {
  const [state, setState] = useState('loading');
  const [nearby, setNearby] = useState(eager);
  const frame = useRef(null);

  useEffect(() => {
    if (eager || nearby) return;
    if (!('IntersectionObserver' in window)) { setNearby(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNearby(true);
      observer.disconnect();
    }, { rootMargin: '320px 120px' });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [eager, nearby]);

  return <div ref={frame} className="db-theme-image" data-load={state}>
    {state === 'loading' && <Skeleton className="db-theme-image-loading" />}
    {state === 'failed' ? <div className="db-theme-image-error"><Icon name="slides" size={24} /><span>Preview unavailable</span></div> :
      (eager || nearby) && <img src={`${import.meta.env.BASE_URL}theme-previews/${theme}/${role}.webp`} alt={label || ''}
        width="560" height="315" decoding="async" draggable={false}
        onLoad={() => setState('ready')} onError={() => setState('failed')} />}
  </div>;
}

export function ThemeCard({ theme, role, label, available, onPreview, onSelect, compare, eager, selected }) {
  const reduced = useReducedMotion();
  return <article className="db-theme-card" data-compared={compare?.checked || undefined} data-selected={selected || undefined}>
    <button type="button" className="db-theme-art" aria-label={`Preview ${theme.name}`} aria-haspopup="dialog"
      onClick={(event) => onPreview(theme, role, event.currentTarget)}>
      <InteractiveCard reduced={reduced}>
        <ThemeImage key={role} theme={theme.id} role={role} label={`${theme.name} ${label.toLowerCase()} slide`} eager={eager} />
      </InteractiveCard>
    </button>
    <div className="db-theme-copy">
      <div className="db-theme-card-title"><h3>{theme.name}</h3><span>{theme.tier}</span></div>
      <p>{theme.description}</p>
      {compare && <p className="db-theme-categories">{theme.categories.join(' / ')}</p>}
      <div className="db-theme-card-actions">
        {available ? <Button type="button" variant="secondary" size="sm" aria-label={`${selected ? 'Keep' : 'Select'} ${theme.name}`}
          onClick={(event) => onSelect(theme, event.currentTarget)}>{selected ? 'Selected theme' : 'Use theme'}</Button> :
          <span className="db-theme-availability">Preview only</span>}
        {compare && <label className="db-theme-compare-choice">
          <input type="checkbox" checked={compare.checked} disabled={compare.disabled} aria-label={`Compare ${theme.name}`}
            onChange={compare.toggle} /> Compare
        </label>}
      </div>
    </div>
  </article>;
}
