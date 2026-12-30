import { themeOptions } from '../../../../server/src/services/presentation/designIntelligence/contract.js';
import { THEMES } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';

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
export const themeCategories = [...new Set(galleryThemes.flatMap((theme) => theme.categories))].sort();
export const previewRoles = [
  ['cover', 'Cover'], ['text', 'Text layout'], ['evidence', 'Evidence'], ['image', 'Image layout'], ['conclusion', 'Conclusion'],
];
