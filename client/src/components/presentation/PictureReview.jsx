import { useEffect, useMemo, useRef, useState } from 'react';
import { ADVANCED_POLICY } from '../../../../server/src/services/presentation/design/designRegistry.js';
import { advancedLayouts } from '../../../../server/src/services/presentation/design/advanced/catalog.js';
import { pictureLayouts, pictureRegistry } from '../../../../server/src/services/presentation/design/pictureLayouts.js';
import { locatorLabel, pictureKey, picturePlacementSchema, recommendPictures } from '../../../../server/src/services/presentation/design/ownedPictures.js';
import { usesStructuredFrame } from '../../../../server/src/services/presentation/design/visualization/schema.js';
import Button from '../ui/Button.jsx';
import SlideCanvas from './SlideCanvas.jsx';
import { resolvePreview } from './resolvePreview.js';
import SourcePicture from './SourcePicture.jsx';

const boardroom = { id: 'boardroom', version: 2 };
const labels = { hero: 'Primary picture', 'hero-secondary': 'Second picture' };
const fallbackFocal = { x: .5, y: .5 };
const completeFrame = { x: 0, y: 0, w: 1, h: 1 };

export default function PictureReview({ slide, plan, theme, catalog, assets, onClose, onApply }) {
  const node = useRef(null);
  const trigger = useRef(document.activeElement);
  const [slideId] = useState(() => slide.design?.slideId ?? crypto.randomUUID());
  const [placements, setPlacements] = useState(slide.design?.pictures?.placements ?? []);
  const [slot, setSlot] = useState('hero');
  const current = placements.find((item) => item.slot === slot);
  const prior = slide.design;
  const themePin = pictureRegistry.theme(prior?.theme ?? boardroom) ? prior?.theme ?? boardroom : boardroom;
  const compatible = [...advancedLayouts(themePin, slide.type), ...pictureLayouts(themePin, slide.type)];
  const options = compatible.filter((layout) => layout.slots.some(({ name }) => name === 'hero'));
  const originalLayout = options.find(({ id }) => id === prior?.layout.id);
  const [layoutId, chooseLayout] = useState(originalLayout?.id ?? options.find(({ advanced }) => advanced.family === 'figure')?.id
    ?? options[0]?.id);
  const layout = options.find(({ id }) => id === layoutId);
  const frame = layout?.slots.find(({ name }) => name === slot)?.box;
  const supported = Boolean(layout && !usesStructuredFrame(prior?.visualization));
  const ordered = useMemo(() => recommendPictures({ assets: [...assets.values()], slide, plan, frame }), [assets, slide, plan, frame]);
  const [candidate, setCandidate] = useState(current ? pictureKey(current.ref) : '');
  const picked = assets.get(candidate);
  const active = current && pictureKey(current.ref);

  useEffect(() => {
    const dialog = node.current;
    dialog.showModal();
    return () => { dialog.close(); trigger.current?.focus(); };
  }, []);

  function design() {
    if (!placements.length && !prior?.pictures) return prior;
    const { asset: _asset, continuity: _continuity, material = {}, ...pin } = prior ?? {};
    const { caption: _caption, second: _second, ...remaining } = material;
    return { ...pin, slideId, policy: ADVANCED_POLICY, theme: themePin,
      layout: { id: layout.id, version: layout.version },
      ...(Object.keys(remaining).length && { material: remaining }),
      pictures: placements.length ? { version: 1, placements } : undefined };
  }
  const draft = supported ? { ...slide, design: design() } : slide;
  const validPlacements = placements.every((item) => picturePlacementSchema.safeParse(item).success);
  const preview = resolvePreview(draft, plan, assets);
  const validationError = !validPlacements && 'Keep the crop and protected region inside the source.';
  function chooseSlot(next) {
    setSlot(next);
    const placement = placements.find((item) => item.slot === next);
    setCandidate(placement ? pictureKey(placement.ref) : '');
  }
  function change(patch) {
    setPlacements((prior) => prior.map((item) => item.slot === slot ? { ...item, ...patch } : item));
  }
  function usePicture(asset) {
    const next = { ref: asset.ref, slot, fit: 'contain', purpose: 'evidence', focal: fallbackFocal,
      ...(current?.continuity && { continuity: current.continuity }) };
    setPlacements((prior) => [...prior.filter((item) => item.slot !== slot), next]);
  }
  return <dialog ref={node} className="deck-dialog deck-composition-dialog" aria-labelledby="source-picture-heading"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <h2 id="source-picture-heading">Source pictures</h2>
    <p>Browse images from this presentation’s source files. Rankings use source references and layout fit; they do not verify image content.</p>
    {!catalog && <p role="status">Loading the source picture catalog…</p>}
    {catalog?.error && <p role="alert">{catalog.error}</p>}
    {catalog && !catalog.error && !catalog.writesEnabled && <p role="status">This server has disabled experimental design edits.</p>}
    {!supported && <p role="status">This slide has no compatible source picture layout.</p>}
    {supported && <>
      <div className="deck-inline">
        <label>Picture layout <select value={layoutId} onChange={(event) => { chooseLayout(event.target.value); chooseSlot('hero'); }}>
          {options.map((item) => <option key={item.id} value={item.id}>{item.presentation.label}</option>)}
        </select></label>
        <label>Picture slot <select value={slot} onChange={(event) => chooseSlot(event.target.value)}>
          {Object.entries(labels).filter(([key]) => layout.slots.some(({ name }) => name === key)
            || placements.some((item) => item.slot === key)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      {!prior && <p>Applying a picture explicitly opts this slide into the Boardroom composition system.</p>}
      {prior?.asset && <p>Applying replaces the decorative picture pin. Undo restores the prior slide.</p>}
      <label>Available images <select value={candidate} onChange={(event) => setCandidate(event.target.value)}>
        <option value="">Choose a source picture</option>
        {ordered.map(({ asset, eligible }) => <option key={pictureKey(asset.ref)} value={pictureKey(asset.ref)} disabled={!eligible}>
          {[asset.caption || asset.alt, asset.fileName, locatorLabel(asset.locator)].filter(Boolean).join(' · ')}
          {!eligible && ' · unavailable'}
        </option>)}
      </select></label>
      {picked && <div className="deck-inline">
        <SourcePicture asset={picked} size="thumbnail" style={{ width: 125, height: 82, objectFit: 'contain' }} />
        <div><p>{picked.fileName} · {picked.width} × {picked.height} · revision {picked.ref.revision}</p>
          <ul>{ordered.find(({ asset }) => pictureKey(asset.ref) === candidate)?.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        </div>
        <Button size="sm" variant="secondary" disabled={!catalog?.writesEnabled || candidate === active
          || !ordered.find(({ asset }) => pictureKey(asset.ref) === candidate)?.eligible
          || slot === 'hero-secondary' && !placements.some((item) => item.slot === 'hero')}
          onClick={() => usePicture(picked)}>{current ? 'Replace picture' : 'Use picture'}</Button>
      </div>}
      {current && <fieldset>
        <legend>{labels[slot]} controls</legend>
        <div className="deck-inline">
          <label>Fit <select aria-label="Picture fit" value={current.fit} onChange={(event) => change({ fit: event.target.value,
            window: event.target.value === 'cover' ? current.window : undefined })}>
            <option value="contain">Contain</option><option value="cover">Cover</option><option value="original">Original size, up to the frame</option>
          </select></label>
          <label>Use <select aria-label="Picture use" value={current.purpose ?? 'evidence'} onChange={(event) => change({ purpose: event.target.value })}>
            <option value="evidence">Preserve source evidence</option><option value="illustrative">Illustrative photograph or artwork</option>
          </select></label>
          <Button size="sm" variant="ghost" onClick={() => setPlacements((prior) =>
            slot === 'hero' ? [] : prior.filter((item) => item.slot !== slot))}>
            {slot === 'hero' && placements.length > 1 ? 'Remove both pictures' : 'Remove picture'}
          </Button>
        </div>
        <div className="deck-inline">{['x', 'y'].map((axis) => <label key={axis}>
          {axis === 'x' ? 'Horizontal focus' : 'Vertical focus'} <input type="range" min="0" max="1" step="0.01"
            value={(current.focal ?? fallbackFocal)[axis]} onChange={(event) =>
              change({ focal: { ...(current.focal ?? fallbackFocal), [axis]: Number(event.target.value) } })} />
        </label>)}</div>
        {current.fit === 'cover' && current.purpose === 'illustrative' && <details>
          <summary>Manual crop and protected region</summary>
          {['window', 'protected'].map((field) => <fieldset key={field}>
            <legend>{field === 'window' ? 'Source crop window (%)' : 'Protected rectangle (%)'}</legend>
            {!current[field] ? <Button size="sm" variant="secondary" onClick={() => change({ [field]: completeFrame })}>
              {field === 'window' ? 'Specify crop window' : 'Specify protected region'}
            </Button> : <>
              <div className="deck-inline">{[['x', 'Left'], ['y', 'Top'], ['w', 'Width'], ['h', 'Height']].map(([axis, label]) => <label key={axis}>
                {label} <input type="number" min="0" max="100" step="1" value={Math.round(current[field][axis] * 100)}
                  onChange={(event) => change({ [field]: { ...current[field], [axis]: Number(event.target.value) / 100 } })} />
              </label>)}</div>
              <Button size="sm" variant="ghost" onClick={() => change({ [field]: undefined })}>Reset {field === 'window' ? 'crop' : 'protection'}</Button>
            </>}
          </fieldset>)}
        </details>}
        {['caption', 'alt', 'credit'].map((field) => <label key={field}>
          {{ caption: 'Caption', alt: 'Alternative text', credit: 'Credit' }[field]}
          <input type="text" maxLength={{ caption: 160, alt: 200, credit: 120 }[field]}
            value={current[field] ?? ''} onChange={(event) => change({ [field]: event.target.value || undefined })} />
        </label>)}
      </fieldset>}
      {preview.scene && <SlideCanvas slide={draft} scene={preview.scene} theme={theme} />}
      {(validationError || preview.error) && <p role="alert">{validationError || preview.error}</p>}
      {preview.scene?.diagnostics.map(({ code, message, slot }, index) => <p key={`${code}-${slot}-${index}`}>{message}</p>)}
    </>}
    {catalog?.issues?.length > 0 && <details><summary>Source processing notes</summary><ul>{catalog.issues.map(({ fileName, message }, index) =>
      <li key={index}>{fileName}: {message}</li>)}</ul></details>}
    <div className="deck-inline">
      <Button size="sm" variant="secondary" onClick={onClose}>Cancel</Button>
      <Button size="sm" disabled={!supported || !catalog?.writesEnabled || validationError || preview.error || (!placements.length && !prior?.pictures)}
        onClick={() => onApply(design())}>Apply picture changes</Button>
    </div>
  </dialog>;
}
