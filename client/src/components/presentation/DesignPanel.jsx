import { useEffect, useState } from 'react';
import { ADVANCED_POLICY } from '../../../../server/src/services/presentation/design/designRegistry.js';
import { registryFor } from '../../../../server/src/services/presentation/design/designCatalog.js';
import { getDesignLayouts, getDesignRecommendation, requestDesignRecommendation } from '../../services/presentation.service.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import ThemeGallery, { galleryThemes } from './ThemeGallery.jsx';

export default function DesignPanel({ record, plan, slide, theme, dirty, disabled, onReview, onPictures }) {
  const [state, setState] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [layout, setLayout] = useState('');
  const [typography, setTypography] = useState(slide.design?.fontProfile ?? 'theme');
  const [accent, setAccent] = useState(slide.design?.customization?.accent ?? 'theme');
  const [density, setDensity] = useState(slide.design?.customization?.density ?? 'theme');
  const [gallery, setGallery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { design, slideNumber } = slide;
  const { id, planVersion } = record;
  const advanced = design?.policy === ADVANCED_POLICY;
  const pinned = plan.slides.some((entry) => entry.design);
  const themes = new Set(plan.slides.map((entry) => entry.design?.theme.id ?? theme));
  const current = galleryThemes.find((entry) => entry.id === (design?.theme.id ?? theme));
  const layoutLabel = design && registryFor(design.policy).layout(design.layout)?.presentation?.label;

  useEffect(() => {
    const controller = new AbortController();
    getDesignRecommendation(id, controller.signal, false).then(setState).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!advanced || dirty || !state?.writesEnabled) return undefined;
    const controller = new AbortController();
    getDesignLayouts(id, { planVersion, slideNumber }, controller.signal).then(setCatalog).catch((failure) => {
      if (!controller.signal.aborted) setCatalog({ error: failure.message });
    });
    return () => controller.abort();
  }, [id, planVersion, slideNumber, advanced, dirty, state?.writesEnabled]);

  async function preview(manual) {
    setBusy(true);
    setError('');
    try {
      const result = await requestDesignRecommendation(id, { planVersion, manual });
      onReview(result);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const locked = disabled || dirty || busy || !state;
  const eligibleDensity = catalog?.densities?.length >= 2;
  const variationsChanged = (catalog?.typography && typography !== (design?.fontProfile ?? 'theme'))
    || (catalog?.accent && accent !== (design?.customization?.accent ?? 'theme'))
    || (eligibleDensity && density !== (design?.customization?.density ?? 'theme'));
  return <div className="sf-design-panel">
    {error && <Alert tone="error">{error}</Alert>}
    {dirty && <p role="status">Save your draft to preview design changes.</p>}
    <section aria-label="Presentation theme">
      <span className="sf-design-kicker">{themes.size > 1 ? 'MIXED THEMES · THIS SLIDE' : 'CURRENT THEME'}</span>
      <h3>{current?.name ?? 'Saved theme'}{design ? ` · v${design.theme.version}` : ' · Standard'}</h3>
      <Button size="sm" variant="secondary" disabled={locked} loading={busy} onClick={() => setGallery(true)}>Browse and switch theme</Button>
      <p>Theme changes are reviewed for the whole presentation.
        {pinned && ' Standard palettes are available for presentations without premium pins.'}</p>
    </section>
    <section aria-label="Slide design">
      <span className="sf-design-kicker">SLIDE {String(slideNumber).padStart(2, '0')}</span>
      <h3>{layoutLabel ?? 'Current layout'}</h3>
      {advanced && state?.writesEnabled && !dirty ? <>
        {!catalog && <p role="status">Checking compatible layouts and density…</p>}
        {catalog?.error && <Alert tone="error">{catalog.error}</Alert>}
        {catalog?.layouts?.length > 0 && <div className="sf-design-controls">
          <label>Compatible layout<select value={layout} onChange={(event) => setLayout(event.target.value)}>
            <option value="">Choose a layout</option>
            {catalog.layouts.map(({ id: option, version, label }) => <option key={`${option}@${version}`} value={`${option}@${version}`}>{label}</option>)}
          </select></label>
          <Button size="sm" variant="secondary" disabled={locked || !layout} onClick={() => {
            const { id, version } = catalog.layouts.find((entry) => `${entry.id}@${entry.version}` === layout);
            preview({ kind: 'layout', slideNumber, layout: { id, version } });
          }}>Preview layout</Button>
        </div>}
        {catalog?.layouts?.length === 0 && <p>No other layout can preserve this slide’s visible content.</p>}
        <div className="sf-design-controls sf-design-variation">
          {catalog?.typography && <label>Typography<select value={typography} onChange={(event) => setTypography(event.target.value)}>
            <option value="theme">Theme fonts</option><option value="portable">Portable Office fonts</option>
          </select></label>}
          {catalog?.accent && <label>Accent color<select value={accent} onChange={(event) => setAccent(event.target.value)}>
            <option value="theme">Theme accent</option><option value="neutral">Neutral accent</option>
          </select></label>}
          {eligibleDensity && <label>Layout density<select value={density} onChange={(event) => setDensity(event.target.value)}>
            {!catalog.densities.includes(density) && <option value={density}>{density} (current)</option>}
            {catalog.densities.map((choice) => <option value={choice} key={choice}>
              {{ theme: 'Theme spacing', compact: 'Compact', spacious: 'Spacious' }[choice]}
            </option>)}
          </select></label>}
        </div>
        {(catalog?.typography || catalog?.accent || eligibleDensity) && <Button size="sm" variant="secondary" disabled={locked || !variationsChanged}
          onClick={() => preview({ kind: 'variation', slideNumber, typography, accent, ...(eligibleDensity && { density }) })}>
          Preview variations
        </Button>}
      </> : <p>Layout variations are available for eligible advanced theme slides.</p>}
      {record.sourceFiles?.length > 0 && <Button size="sm" variant="secondary" disabled={disabled} onClick={onPictures}>
        {design?.pictures ? 'Crop and focal point' : 'Source pictures'}
      </Button>}
    </section>
    <Button size="sm" variant="secondary" disabled={disabled || busy} onClick={() => onReview()}>AI recommendations and pending reviews</Button>
    {gallery && <ThemeGallery selected={themes.size === 1 ? current?.id : null} onClose={() => setGallery(false)}
      canSelect={(choice) => choice.version ? state.writesEnabled : !pinned}
      onSelect={(choice) => {
        setGallery(false);
        if (themes.size !== 1 || choice.id !== current?.id) preview({ kind: 'theme', theme: choice.id });
      }} />}
  </div>;
}
