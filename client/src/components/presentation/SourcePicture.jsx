import { createContext, useContext, useEffect, useState } from 'react';
import { pictureKey } from '../../../../server/src/services/presentation/design/ownedPictures.js';
import { getSourcePicture } from '../../services/presentation.service.js';

export const PicturePreviewContext = createContext(null);

export default function SourcePicture({ asset, size = 'preview', style, reportMissing = false }) {
  const context = useContext(PicturePreviewContext);
  const presentationId = context?.id;
  const onMissing = reportMissing ? context?.onMissing : null;
  const { fileId, id, revision } = asset.ref;
  const key = pictureKey(asset.ref);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!presentationId) return undefined;
    const controller = new AbortController();
    let url;
    getSourcePicture(presentationId, { fileId, id, revision }, size, controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setResult({ key, url });
    }).catch(() => {
      if (controller.signal.aborted) return;
      setResult({ key, url: null });
      onMissing?.(key);
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [presentationId, fileId, id, revision, key, size, onMissing]);
  if (result?.key !== key) return <span className="deck-slide-placeholder">Loading source picture…</span>;
  if (!result.url) return <span className="deck-slide-placeholder">Source picture unavailable</span>;
  return <img src={result.url} style={style} alt={asset.alt || ''} draggable={false} />;
}
