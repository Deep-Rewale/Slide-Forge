import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown } from 'lucide-react';
import { Navbar1 } from '@/components/ui/navbar-1';
import Logo from '../ui/Logo.jsx';
import { sections } from './landingContent.js';
import { Icon } from '../dashboard/Controls.jsx';
import useThemeReveal from './useThemeReveal.js';
import useLandingScroll from './useLandingScroll.js';
import PresentationShowcase from './PresentationShowcase.jsx';
import './hero.css';

const links = [['Home', '#landing-main'], ...sections];

function NavAppearance() {
  const [dark, toggle] = useThemeReveal();
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button type="button" className="forge-nav-appearance" aria-label={label} title={label}
      data-mode={dark ? 'dark' : 'light'} onClick={toggle}>
      <Icon name="light" size={17} />
      <Icon name="dark" size={17} />
    </button>
  );
}

export function LandingNav({ createPath, accountPath, accountLabel }) {
  const current = useLandingScroll();

  return (
    <Navbar1 brand={<Logo to="#landing-main" reloadDocument />} links={links} current={current} actions={<NavAppearance />}
      account={<Link className="forge-nav-account" to={accountPath}><span className="forge-nav-label">{accountLabel}</span></Link>}
      cta={<Link className="forge-button forge-primary" to={createPath}><span>Get Started</span></Link>} />
  );
}

export function ProductHero({ createPath }) {
  const hero = useRef(null);

  useLayoutEffect(() => {
    const element = hero.current;
    const navigation = performance.getEntriesByType('navigation')[0];
    if (location.hash || scrollY || navigation?.type === 'back_forward') return;
    element.dataset.enter = '';
    const settle = () => { delete element.dataset.enter; };
    window.addEventListener('scroll', settle, { once: true, passive: true });
    return () => {
      window.removeEventListener('scroll', settle);
      settle();
    };
  }, []);

  return (
    <section ref={hero} className="forge-hero" aria-labelledby="signal-title"
      onFocusCapture={() => { delete hero.current.dataset.enter; }}>
      <div className="forge-hero-inner">
        <div className="forge-hero-masthead">
          <h1 id="signal-title" tabIndex={-1}>
            <span><span>Turn any file into</span></span>{' '}
            <span><span>a presentation.</span></span>
          </h1>
          <div className="forge-hero-copy">
            <p>Make slides from documents, spreadsheets and images. Check the sources and export an editable PowerPoint.</p>
            <div className="forge-hero-choices">
              <Link to={createPath} className="forge-button forge-primary">
                {createPath === '/register' ? 'Try for free' : 'Create a presentation'}
              </Link>
              <a className="forge-button forge-hero-explore" href="#hero-preview">
                See the preview <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
        <PresentationShowcase />
      </div>
    </section>
  );
}
