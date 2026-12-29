import { Link } from 'react-router-dom';
import Logo from '../components/ui/Logo.jsx';
import Appearance from '../components/ui/Appearance.jsx';
import StudioIcon from '../components/ui/StudioIcon.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');

  return (
    <div className="studio-recovery">
      <header><Logo /><Appearance /></header>
      <main className="studio-recovery-content" aria-labelledby="recovery-title">
        <div className="studio-recovery-art" aria-hidden="true">
          <span /><span /><span /><strong>404</strong>
        </div>
        <p className="studio-label">Page not found</p>
        <h1 id="recovery-title">This slide is missing</h1>
        <p>The page you were looking for doesn’t exist or has moved.</p>
        <nav aria-label="Recovery">
          <Link to="/">
            <i><StudioIcon name="home" /></i>
            <span><strong>Back to home</strong><small>Visit the SlideForge homepage</small></span>
            <StudioIcon name="chevron" size={17} />
          </Link>
          <Link to="/dashboard">
            <i><StudioIcon name="grid" /></i>
            <span><strong>Go to dashboard</strong><small>Return to your projects</small></span>
            <StudioIcon name="chevron" size={17} />
          </Link>
        </nav>
      </main>
    </div>
  );
}
