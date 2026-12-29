import { snapshotHash } from './presentationSnapshots.js';

const without = (value, names) => Object.fromEntries(Object.entries(value).filter(([key]) => !names.includes(key)));
const fields = {
  title: ['title'], text: ['subtitle', 'bodyContent', 'keyPoints'],
  visual: ['chartData', 'tableData', 'chartRecommendation', 'tableRecommendation', 'visualRecommendation'],
  layout: ['type', 'textPlacement', 'design'], notes: ['speakerNotes'], sources: ['sourceReferences'],
};
const project = (slide, keys) => keys.map((key) => slide[key] ?? null);

/** Match pinned slides by identity, and use revision-local heuristics for legacy content. */
export function compareVersions(historical, currentPlan, currentTheme, currentSources) {
  const before = historical.plan.slides;
  const after = currentPlan?.slides ?? [];
  const left = new Set(before.keys());
  const right = new Set(after.keys());
  const pairs = [];
  function matchBy(key, basis) {
    const group = (slides, indices) => {
      const result = new Map();
      for (const index of indices) {
        const value = key(slides[index]);
        if (value) result.set(value, [...(result.get(value) ?? []), index]);
      }
      return result;
    };
    const first = group(before, left);
    const second = group(after, right);
    for (const [value, positions] of first) {
      const others = second.get(value);
      if (positions.length !== 1 || others?.length !== 1) continue;
      const [from] = positions;
      const [to] = others;
      left.delete(from);
      right.delete(to);
      pairs.push({ from, to, basis });
    }
  }
  matchBy((slide) => slide.design?.slideId, 'slide-id');
  matchBy((slide) => !slide.design && snapshotHash(without(slide, ['slideNumber'])), 'identical-content');
  matchBy((slide) => !slide.design && snapshotHash(without(slide, ['slideNumber', 'title'])), 'identical-body');
  matchBy(({ title, design }) => !design && title.trim().toLowerCase(), 'unique-title');
  const moves = new Set();
  pairs.sort((a, b) => a.from - b.from).forEach((a, index) => {
    for (const b of pairs.slice(index + 1)) {
      if (a.to > b.to) { moves.add(a); moves.add(b); }
    }
  });
  const changed = pairs.flatMap((pair) => {
    const { from, to, basis } = pair;
    const categories = Object.entries(fields).filter(([, keys]) =>
      snapshotHash(project(before[from], keys)) !== snapshotHash(project(after[to], keys))).map(([key]) => key);
    return categories.length || moves.has(pair) ? [{
      historicalSlide: from + 1, currentSlide: to + 1, historicalTitle: before[from].title, currentTitle: after[to].title,
      categories, reordered: moves.has(pair), basis,
    }] : [];
  });
  const unmatched = (slides, indices) => [...indices].map((index) => ({ slideNumber: index + 1, title: slides[index].title }));
  const ambiguous = left.size > 0 && right.size > 0;
  return {
    themeChanged: historical.theme !== currentTheme, titleChanged: historical.plan.title !== currentPlan?.title,
    deckFieldsChanged: ['subtitle', 'objective', 'audience', 'themeHints'].filter((field) =>
      snapshotHash(historical.plan[field] ?? null) !== snapshotHash(currentPlan?.[field] ?? null)),
    sourceChanged: currentSources ? snapshotHash([historical.sourceFiles, historical.sourceRevisions])
      !== snapshotHash([currentSources.files, currentSources.revisions]) : false,
    changed,
    removed: ambiguous ? [] : unmatched(before, left),
    added: ambiguous ? [] : unmatched(after, right),
    historicalOnly: ambiguous ? unmatched(before, left) : [],
    currentOnly: ambiguous ? unmatched(after, right) : [],
    uncertain: ambiguous || pairs.some(({ basis }) => basis !== 'identical-content' && basis !== 'slide-id'),
  };
}
