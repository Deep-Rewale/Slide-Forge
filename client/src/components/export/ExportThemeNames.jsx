import { galleryThemes } from '../presentation/themeCatalog.js';

export default function ExportThemeNames({ slides, standardTheme }) {
  const names = slides.map(slide => {
    const pin = slide.design?.theme?.id;
    return pin ? galleryThemes.find(theme => theme.id === pin)?.name ?? pin : standardTheme;
  });
  return [...new Set(names)].join(', ');
}
