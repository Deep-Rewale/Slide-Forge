import { useCallback, useMemo } from 'react';
import { resolveTheme } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';
import { pictureKey } from '../../../../server/src/services/presentation/design/ownedPictures.js';
import useAsync from '../../hooks/useAsync.js';
import useSlideAsset from '../../hooks/useSlideAsset.js';
import { getPictureCatalog } from '../../services/presentation.service.js';
import SlideCanvas from '../presentation/SlideCanvas.jsx';
import { resolvePreview } from '../presentation/resolvePreview.js';
import { previewLayout } from '../presentation/previewLayout.js';
import { PicturePreviewContext } from '../presentation/SourcePicture.jsx';
import '../presentation/workspace.css';

// Read-only saved slide, using the editor's own layout, assets and typefaces.
export default function SlideCover({ deck, fallback, index = 0 }) {
  const { plan, id, visualStyle } = deck;
  const slide = plan.slides[index];
  const theme = resolveTheme(visualStyle);
  const asset = useSlideAsset(id, slide, index);
  const fetchPictures = useCallback(() => getPictureCatalog(id), [id]);
  const catalog = useAsync(fetchPictures, { immediate: Boolean(slide.design?.pictures) });
  const { scene, error } = useMemo(() => {
    const pictures = new Map((catalog.data?.assets ?? []).map((entry) => [pictureKey(entry.ref), entry]));
    return resolvePreview(slide, plan, pictures);
  }, [slide, plan, catalog.data]);
  const items = useMemo(() => !error && !scene ? previewLayout(slide, plan, theme, asset.value) : [],
    [error, scene, slide, plan, theme, asset.value]);
  if (error || asset.status === 'error' || catalog.isError) return fallback;
  return <PicturePreviewContext.Provider value={{ id }}>
    <SlideCanvas slide={slide} theme={theme} scene={scene} items={items} assetState={asset.status} />
  </PicturePreviewContext.Provider>;
}
