import Hero from '../components/landing/Hero.jsx';
import SupportedFiles from '../components/landing/SupportedFiles.jsx';
import HowItWorks from '../components/landing/HowItWorks.jsx';
import Features from '../components/landing/Features.jsx';
import SourceVerification from '../components/landing/SourceVerification.jsx';
import Examples from '../components/landing/Examples.jsx';
import Faq from '../components/landing/Faq.jsx';
import FinalCta from '../components/landing/FinalCta.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function LandingPage() {
  useDocumentTitle(null);

  return (
    <>
      <Hero />
      <SupportedFiles />
      <HowItWorks />
      <Features />
      <SourceVerification />
      <Examples />
      <Faq />
      <FinalCta />
    </>
  );
}
