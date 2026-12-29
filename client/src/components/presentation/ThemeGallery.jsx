import { useEffect, useRef, useState } from 'react';
import { themeOptions } from '../../../../server/src/services/presentation/designIntelligence/contract.js';
import { THEMES } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';
import Button from '../ui/Button.jsx';
import './design.css';

const descriptions = {
  professional: ['Navy headings, brass accents and clear evidence panels.', ['Business', 'Finance']],
  minimal: ['A quiet white canvas with clean typography and teal accents.', ['Business', 'Education']],
  dark: ['Deep blue surfaces and warm accents for screen-first decks.', ['Technology', 'Creative']],
  boardroom: ['Formal editorial hierarchy for recommendations, decisions and evidence.', ['Business', 'Finance']],
  'obsidian-systems': ['Dark instrument panels and precise grids for technical stories.', ['Technology', 'Finance']],
  venture: ['Confident headlines and a punchy cadence for pitches and milestones.', ['Business', 'Marketing']],
  dispatch: ['Editorial typography with strong photo and reading layouts.', ['Research', 'Marketing']],
  'data-intelligence': ['Structured evidence, strong labels and room for analytical detail.', ['Finance', 'Technology']],
  'studio-pop': ['Expressive color and graphic compositions for creative presentations.', ['Creative', 'Education']],
  'research-folio': ['Quiet academic typography for findings, exhibits and source-led arguments.', ['Research', 'Education']],
  cinematic: ['Dramatic image treatments and spare, high-impact statements.', ['Creative', 'Marketing']],
  'swiss-grid': ['Disciplined alignment and strong typography for clear comparisons.', ['Education', 'Technology']],
  atelier: ['Refined typography, warm surfaces and generous product photography.', ['Creative', 'Marketing']],
  'campaign-signal': ['Bold campaign treatments for positioning, creative work and results.', ['Marketing', 'Business']],
};
export const galleryThemes = [...themeOptions, ...Object.values(THEMES)].map(({ id, name, version }) => {
  const [description, categories] = descriptions[id];
  return { id, name, version, description, categories, tier: version ? 'Premium' : 'Standard' };
});
const categories = [...new Set(galleryThemes.flatMap((theme) => theme.categories))].sort();
const roles = ['Cover', 'Text', 'Evidence', 'Image', 'Conclusion'];

function ThemePreview({ theme, role }) {
  const [failed, setFailed] = useState(false);
  return <div className="sf-theme-preview">
    {failed ? <p>Slide preview unavailable.</p> : <img
      src={`${import.meta.env.BASE_URL}theme-previews/${theme.id}/${role.toLowerCase()}.webp`}
      width="560" height="315" loading="lazy" decoding="async" onError={() => setFailed(true)}
      alt={`${theme.name} ${role.toLowerCase()} slide`} />}
  </div>;
}

export default function ThemeGallery({ selected, onSelect, onClose, initialTier = '', canSelect = () => true }) {
  const dialog = useRef(null);
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState(initialTier);
  const [category, setCategory] = useState('');
  const [role, setRole] = useState('Cover');
  const [compared, setCompared] = useState([]);
  const [compare, setCompare] = useState(false);
  const filtered = galleryThemes.filter((theme) => (!tier || tier === theme.tier)
    && (!category || theme.categories.includes(category))
    && `${theme.name} ${theme.description} ${theme.categories.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()));
  const visible = compare ? galleryThemes.filter(({ id }) => compared.includes(id)) : filtered;

  useEffect(() => {
    const node = dialog.current;
    const origin = document.activeElement;
    node.showModal();
    node.querySelector('input').focus();
    return () => { node.close(); origin?.focus(); };
  }, []);

  return <dialog ref={dialog} className="sf-design-dialog sf-gallery" aria-labelledby="sf-gallery-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="sf-design-header">
      <div><span className="sf-design-kicker">SLIDEFORGE / DESIGN LIBRARY</span>
        <h2 id="sf-gallery-title">Theme gallery</h2>
        <p>Browse real slides and compare how each theme handles the same kind of content.</p></div>
      <Button variant="ghost" size="sm" onClick={onClose}>Close gallery</Button>
    </header>
    <div className="sf-design-controls sf-gallery-controls">
      <label>Search themes<input type="search" placeholder="Name, style or category" value={query} disabled={compare}
        onChange={(event) => setQuery(event.target.value)} /></label>
      <label>Collection<select value={tier} disabled={compare} onChange={(event) => setTier(event.target.value)}>
        <option value="">All themes</option><option>Premium</option><option>Standard</option>
      </select></label>
      <label>Category<select value={category} disabled={compare} onChange={(event) => setCategory(event.target.value)}>
        <option value="">All categories</option>{categories.map((name) => <option key={name}>{name}</option>)}
      </select></label>
    </div>
    <div className="sf-gallery-toolbar">
      <div role="group" aria-label="Slide preview type" className="sf-design-segments">
        {roles.map((name) => <button key={name} type="button" aria-pressed={name === role} onClick={() => setRole(name)}>{name}</button>)}
      </div>
      <Button variant="secondary" size="sm" disabled={!compare && compared.length < 2} onClick={() => setCompare(!compare)}>
        {compare ? 'Back to all themes' : `Compare themes (${compared.length}/3)`}
      </Button>
    </div>
    <p className="sf-gallery-count" role="status">{visible.length} {visible.length === 1 ? 'theme' : 'themes'}
      {compare ? ' compared' : ' found'}{compared.length === 3 && ' · comparison is full'}</p>
    {!visible.length && <div className="sf-design-empty"><strong>No matching themes</strong>
      <p>Try another search or clear the filters.</p>
      <Button size="sm" variant="secondary" onClick={() => { setQuery(''); setTier(''); setCategory(''); }}>Clear filters</Button>
    </div>}
    <ul className={`sf-gallery-grid${compare ? ' sf-gallery-compare' : ''}`}>
      {visible.map((theme) => {
        const marked = compared.includes(theme.id);
        return <li key={theme.id} className="sf-theme-card">
          <ThemePreview key={role} theme={theme} role={role} />
          <div className="sf-theme-copy">
            <span className="sf-design-kicker">{theme.tier}{theme.version && ` · v${theme.version}`}</span>
            <h3>{theme.name}</h3><p>{theme.description}</p>
            <div className="sf-design-tags">{theme.categories.map((name) => <span key={name}>{name}</span>)}</div>
            <div className="sf-gallery-actions">
              <Button size="sm" variant={selected === theme.id ? 'secondary' : 'primary'} disabled={!canSelect(theme)}
                onClick={() => onSelect(theme)}>{selected === theme.id ? `Keep ${theme.name}` : `Select ${theme.name}`}</Button>
              {!compare && <label><input type="checkbox" checked={marked} disabled={!marked && compared.length === 3}
                aria-label={`Compare ${theme.name}`} onChange={() => setCompared(marked
                  ? compared.filter((id) => id !== theme.id) : [...compared, theme.id])} /> Compare</label>}
            </div>
          </div>
        </li>;
      })}
    </ul>
  </dialog>;
}
