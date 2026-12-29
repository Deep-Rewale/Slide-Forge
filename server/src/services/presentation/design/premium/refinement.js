import { columns, makeLayouts } from './layouts.js';
import { strategyFrames } from './strategyFrames.js';
import { editorialFrames } from './editorialFrames.js';
import { commercialFrames } from './commercialFrames.js';

const versions = {
  ...strategyFrames, ...editorialFrames, ...commercialFrames,
};

const openFace = (font, override) => ({
  ...font, office: override ?? font.preferred, fallback: font.office,
});

export function refinePackage({ theme: previous, recipe }) {
  const { scales, leading, frames, display, evidence } = versions[previous.id];
  const base = previous.typography;
  const theme = {
    ...previous,
    version: previous.version + 1,
    typography: {
      ...base, display: openFace(base.display, display), body: openFace(base.body),
      caption: openFace(base.caption), evidence: openFace(evidence ?? base.evidence),
      scale: scales, displayLeading: leading,
    },
  };
  const g = columns(theme.grid);
  const authored = frames(g, (y, h) => g(0, theme.grid.columns, y, h), theme.grid);
  const layouts = makeLayouts(theme, {
    labels: recipe.labels,
    roles: { ...recipe.roles, ...authored.roles },
    reading: authored.reading ?? recipe.reading,
  }, 2);
  return { theme: { ...theme, preferences: layouts.map(({ id, version }) => ({ id, version })) }, layouts };
}
