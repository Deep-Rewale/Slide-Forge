import { useId } from 'react';
import { Icon } from './Controls.jsx';

// Aceternity Gooey Input: separate the filtered surfaces from the live input
// so the magnifier, caret, and text stay sharp during the split.
// https://ui.aceternity.com/components/gooey-input
export default function DashboardSearch({ inputRef, label, value, onChange, onBlur, onClear }) {
  const id = useId();
  const filter = `${id}-goo`;

  return <div className="db-search" role="search" data-filled={!!value}>
    <svg className="db-search-filter" aria-hidden="true">
      <defs>
        <filter id={filter} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
          <feColorMatrix in="blur" type="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10" result="goo" />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </defs>
    </svg>
    <span className="db-search-surfaces" aria-hidden="true" style={{ filter: `url("#${filter}")` }}>
      <span /><span />
    </span>
    <label className="db-search-trigger" htmlFor={id}>
      <Icon name="search" />
      <span aria-hidden="true">Search</span>
    </label>
    <input id={id} ref={inputRef} type="search" enterKeyHint="search" autoComplete="off"
      aria-label={label} aria-keyshortcuts="Control+k Meta+k" placeholder="Search"
      value={value} onChange={(event) => onChange(event.target.value)} onBlur={onBlur}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        if (value) onClear();
        else event.currentTarget.blur();
      }} />
    {value ? <button type="button" className="db-search-clear" aria-label="Clear search" onClick={() => {
      inputRef.current.focus();
      onClear();
    }}><Icon name="close" size={16} /></button> :
      <kbd aria-hidden="true">{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>}
  </div>;
}
