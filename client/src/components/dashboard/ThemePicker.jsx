import { useState } from 'react';
import Button from '../ui/Button.jsx';
import ThemeGallery, { galleryThemes } from '../presentation/ThemeGallery.jsx';
import { Dialog } from './Controls.jsx';

// Keep the design registry and its validation dependencies off the initial route.
export default function ThemePicker({ id, role, canSelect, showAll, onClose, onSelect }) {
  const [slide, setSlide] = useState(role);
  const theme = galleryThemes.find((item) => item.id === id);
  if (!theme) return <ThemeGallery canSelect={canSelect} onClose={onClose} onSelect={onSelect} />;
  return <Dialog title={theme.name} onClose={onClose}>
    <div className="db-form">
      <img src={`${import.meta.env.BASE_URL}theme-previews/${theme.id}/${slide}.webp`} width="560" height="315" alt={`${theme.name} ${slide} slide`} />
      <div className="sf-design-segments" role="group" aria-label="Slide preview type">
        {['cover', 'text', 'evidence', 'image', 'conclusion'].map((key) => <button key={key} aria-pressed={slide === key}
          onClick={() => setSlide(key)}>{key[0].toUpperCase() + key.slice(1)}</button>)}
      </div>
      <p>{theme.description}</p>
      {!canSelect(theme) && <p>Premium design is unavailable on this server. You can preview this theme or choose a standard theme.</p>}
      <footer>
        <Button variant="secondary" onClick={showAll}>All themes</Button>
        {canSelect(theme) && <Button onClick={() => onSelect(theme)}>Use this theme</Button>}
      </footer>
    </div>
  </Dialog>;
}
