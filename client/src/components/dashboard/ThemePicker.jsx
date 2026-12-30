import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { galleryThemes, previewRoles, themeCategories } from '../presentation/themeCatalog.js';
import Button, { buttonClasses } from '../ui/Button.jsx';
import { Icon, IconButton } from './Controls.jsx';
import { ThemeCard, ThemeImage } from './ThemeCards.jsx';
import { Carousel, CarouselArrow, CarouselContent, CarouselItem, useCarousel } from './lightswind/Carousel.jsx';
import './themes.css';

function PreviewSlides({ theme }) {
  const { selected, go } = useCarousel();
  return <>
    <CarouselContent label="Slide viewer. Use the arrow keys to change slides.">
      {previewRoles.map(([role, label], index) => <CarouselItem key={role} label={`${index + 1} of ${previewRoles.length}: ${label}`}
        hidden={selected !== index}>
        {Math.abs(index - selected) <= 1 ? <ThemeImage theme={theme.id} role={role} label={`${theme.name} ${label.toLowerCase()} slide`} eager /> :
          <div className="db-theme-image" />}
      </CarouselItem>)}
    </CarouselContent>
    <div className="db-theme-stage-controls">
      <p role="status"><strong>{previewRoles[selected][1]}</strong> <span>{selected + 1} / {previewRoles.length}</span></p>
      <div className="db-theme-arrows">
        <CarouselArrow direction={-1} label="Previous slide" />
        <CarouselArrow direction={1} label="Next slide" />
      </div>
    </div>
    <div className="db-theme-filmstrip" role="group" aria-label="Jump to a slide">
      {previewRoles.map(([role, label], index) => <button key={role} type="button" aria-pressed={index === selected}
        aria-label={`Slide ${index + 1}: ${label}`} onClick={() => go(index)}>
        <ThemeImage theme={theme.id} role={role} />
        <span>{label}</span>
      </button>)}
    </div>
  </>;
}

export function ThemeViewer({ preview, canSelect, onClose, onSelect, galleryState }) {
  const title = useId();
  const intro = useId();
  const ref = useRef(null);
  const startIndex = Math.max(0, previewRoles.findIndex(([role]) => preview.role === role));
  const theme = preview.theme;

  useLayoutEffect(() => {
    const node = ref.current;
    const trigger = preview.trigger;
    node.showModal();
    node.querySelector('.db-icon').focus({ preventScroll: true });
    return () => {
      node.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [preview]);

  function close() {
    const node = ref.current;
    if (node.dataset.closing) return;
    node.dataset.closing = 'true';
    const animation = node.getAnimations().find(item => item.animationName === 'db-theme-exit');
    if (!animation) onClose();
    else animation.finished.then(() => { if (node.isConnected) onClose(); }, () => { if (node.isConnected) onClose(); });
  }

  return <dialog ref={ref} className="db-theme-viewer" aria-labelledby={title} aria-describedby={intro}
    onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
    }}>
    <header className="db-theme-viewer-head">
      <div>
        <h2 id={title}>{theme.name}</h2>
        <p id={intro}>{theme.description}</p>
      </div>
      <IconButton icon="close" label="Close preview" onClick={close} />
    </header>
    <Carousel className="db-preview-carousel" label={`${theme.name} slide previews`}
      options={{ startIndex, align: 'start', duration: 20, breakpoints: { '(prefers-reduced-motion: reduce)': { duration: 0 } } }}>
      <PreviewSlides theme={theme} />
    </Carousel>
    <footer className="db-theme-viewer-footer">
      {galleryState && <Link to="/dashboard/themes" state={galleryState}
        className={buttonClasses({ variant: 'secondary', size: 'sm' })}>View all themes</Link>}
      {canSelect(theme) ? <Button onClick={(event) => onSelect(theme, event.currentTarget)}>Use this theme</Button> :
        <p>Premium themes can be previewed here, but this workspace can only use standard themes.</p>}
    </footer>
  </dialog>;
}

export default function DashboardThemeGallery({ canSelect, onSelect, onPreview, goBack, embedded = false, selected }) {
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState('');
  const [category, setCategory] = useState('');
  const [role, setRole] = useState('cover');
  const [compared, setCompared] = useState([]);
  const [compare, setCompare] = useState(false);
  const heading = useRef(null);
  const searchField = useRef(null);
  useLayoutEffect(() => { (embedded ? searchField.current : heading.current)?.focus({ preventScroll: true }); }, [embedded]);
  const label = previewRoles.find(([id]) => id === role)[1];
  const search = query.trim().toLowerCase();
  const visible = galleryThemes.filter((theme) => compare ? compared.includes(theme.id) :
    (!tier || tier === theme.tier) && (!category || theme.categories.includes(category)) &&
    `${theme.name} ${theme.description} ${theme.categories.join(' ')}`.toLowerCase().includes(search));
  function clear() { setQuery(''); setTier(''); setCategory(''); }

  return <section className="db-theme-library" aria-labelledby={embedded ? undefined : 'db-theme-gallery-title'}>
    {!embedded && <header className="db-theme-page-head">
      <button type="button" className="db-theme-back" onClick={goBack}><ArrowLeft size={16} aria-hidden="true" /> Dashboard</button>
      <h1 id="db-theme-gallery-title" ref={heading} tabIndex={-1}>Theme gallery</h1>
      <p>Browse all {galleryThemes.length} presentation themes. Preview the same kinds of slides to see which style fits your story.</p>
    </header>}
    <div className="db-theme-filters">
      <label><span>Search themes</span><span className="db-theme-search-field"><Icon name="search" size={17} />
        <input ref={searchField} data-initial={embedded || undefined} type="search" value={query} disabled={compare} placeholder="Name, style or category"
          onChange={(event) => setQuery(event.target.value)} /></span></label>
      <label>Collection<select value={tier} disabled={compare} onChange={(event) => setTier(event.target.value)}>
        <option value="">All themes</option><option>Premium</option><option>Standard</option>
      </select></label>
      <label>Category<select value={category} disabled={compare} onChange={(event) => setCategory(event.target.value)}>
        <option value="">All categories</option>
        {themeCategories.map((name) => <option key={name}>{name}</option>)}
      </select></label>
    </div>
    <div className="db-theme-toolbar">
      <div role="group" aria-label="Slide preview type" className="db-theme-roles">
        {previewRoles.map(([id, name]) => <button key={id} type="button" aria-pressed={role === id} onClick={() => setRole(id)}>
          {embedded ? id[0].toUpperCase() + id.slice(1) : name}
        </button>)}
      </div>
      <Button variant="secondary" size="sm" disabled={!compare && compared.length < 2} onClick={() => setCompare(!compare)}>
        {compare ? 'Back to all themes' : `Compare themes (${compared.length}/3)`}
      </Button>
    </div>
    <p className="db-theme-count" role="status">{visible.length} {visible.length === 1 ? 'theme' : 'themes'}
      {compare ? ' compared' : ' found'}{compared.length === 3 && '. Comparison is full.'}</p>
    {!visible.length ? <div className="db-theme-empty">
      <Icon name="search" size={22} /><strong>No matching themes</strong>
      <p>Try another search or clear the filters.</p>
      <Button size="sm" variant="secondary" onClick={clear}>Clear filters</Button>
    </div> : <ul className="db-theme-grid" data-compare={compare || undefined}>
      {visible.map((theme, index) => {
        const checked = compared.includes(theme.id);
        return <li key={theme.id}>
          <ThemeCard {...{ theme, role, label, onPreview, onSelect }} available={canSelect(theme)} eager={embedded || index === 0}
            selected={selected === theme.id}
            compare={compare ? undefined : {
              checked, disabled: !checked && compared.length === 3,
              toggle: () => setCompared(current => checked ? current.filter(id => id !== theme.id) : [...current, theme.id]),
            }} />
        </li>;
      })}
    </ul>}
  </section>;
}
