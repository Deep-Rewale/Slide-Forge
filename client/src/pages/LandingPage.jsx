import { useLayoutEffect } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { LandingNav, ProductHero } from '../components/landing/ProductHero.jsx';
import ProductTour from '../components/landing/ProductTour.jsx';
import DeckGallery from '../components/landing/DeckGallery.jsx';
import Closing from '../components/landing/Closing.jsx';
import Faq from '../components/landing/Faq.jsx';
import LandingFooter from '../components/landing/LandingFooter.jsx';
import '../components/landing/landing.css';
import '../components/landing/landingMotion.css';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const createPath = isAuthenticated ? '/dashboard' : '/register';
  const accountPath = isAuthenticated ? '/dashboard' : '/login';
  const accountLabel = isAuthenticated ? 'Dashboard' : 'Sign in';
  useDocumentTitle('Turn any file into a presentation');

  useLayoutEffect(() => {
    const target = document.getElementById(window.location.hash.slice(1));
    target?.scrollIntoView({ behavior: 'instant' });
  }, []);

  return (
    <div className="forge-landing">
      <a className="forge-skip" href="#landing-main">Skip to content</a>
      <LandingNav {...{ createPath, accountPath, accountLabel }} />
      <main id="landing-main" tabIndex={-1}>
        <ProductHero createPath={createPath} />
        <ProductTour />
        <DeckGallery />
        <Faq />
        <Closing {...{ createPath, accountPath, accountLabel }} />
      </main>
      <LandingFooter {...{ createPath, accountPath, accountLabel }} />
    </div>
  );
}
