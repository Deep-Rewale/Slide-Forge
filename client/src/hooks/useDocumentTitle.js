import { useEffect } from 'react';

const BASE_TITLE = 'SlideForge';

/** Set `document.title` for the lifetime of a page. */
export default function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE_TITLE}` : `${BASE_TITLE} — Anything in. Presentation out.`;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [title]);
}
