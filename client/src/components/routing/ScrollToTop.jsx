import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Reset scroll on every navigation, but keep hash-anchor behaviour intact. */
export default function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return; // let the browser handle in-page anchors
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [pathname, hash]);

  return null;
}
