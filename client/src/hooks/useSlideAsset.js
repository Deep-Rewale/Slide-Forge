import { useEffect, useRef, useState } from 'react';
import { slideAssets } from '../services/presentation.service.js';
import { effectiveChartType } from '../../../server/src/services/presentation/planEditing.js';

export default function useSlideAsset(presentationId, slide, selection) {
  const kind = slide?.type === 'appendix' && slide.tableRecommendation ? 'table' : slide?.type;
  const needed = slide && !slide.design && ['chart', 'table', 'image'].includes(kind);
  const overrides = kind === 'chart' ? slide?.chartData : slide?.tableData;
  const references = slide?.sourceReferences.map(({ fileId, refKey }) => ({ fileId, refKey }));
  const assetKey = needed ? JSON.stringify({
    kind, sourceReferences: references,
    ...(kind === 'chart' && { chartType: effectiveChartType(slide) }),
  }) : '';
  const cache = useRef(new Map());
  const [state, setState] = useState(null);

  useEffect(() => {
    if (!assetKey || overrides || cache.current.has(assetKey)) return undefined;
    const controller = new AbortController();
    slideAssets(presentationId, JSON.parse(assetKey), controller.signal).then((asset) => {
      if (controller.signal.aborted) return;
      // Only keep one image in memory; the grids are small.
      if (kind === 'image') {
        for (const [key, value] of cache.current) if (value?.contentType) cache.current.delete(key);
      }
      if (cache.current.size >= 24) cache.current.delete(cache.current.keys().next().value);
      cache.current.set(assetKey, asset);
      setState({ key: assetKey, status: 'ready' });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ key: assetKey, selection, status: 'error' });
    });
    return () => controller.abort();
  }, [assetKey, kind, Boolean(overrides), presentationId, selection]);

  const value = needed ? overrides ?? cache.current.get(assetKey) : undefined;
  const status = !needed || overrides || cache.current.has(assetKey)
    ? 'ready'
    : state?.key === assetKey && state.selection === selection && state.status === 'error' ? 'error' : 'loading';
  return { value, status };
}
