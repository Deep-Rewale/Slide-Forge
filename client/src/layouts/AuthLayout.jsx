import { Link, Outlet, useLocation } from 'react-router-dom';
import Logo from '../components/ui/Logo.jsx';
import StudioIcon from '../components/ui/StudioIcon.jsx';
import Appearance from '../components/ui/Appearance.jsx';
import SampleDeck from '../components/ui/SampleDeck.jsx';

export default function AuthLayout() {
  const joining = useLocation().pathname === '/register';
  return (
    <main className="studio-auth">
      <div className="studio-auth-body">
        <header className="studio-auth-bar">
          <Logo />
          <Appearance />
          <Link to="/" className="studio-back-link"><StudioIcon name="back" size={15} /> Back to site</Link>
        </header>
        <div className="studio-auth-form"><Outlet /></div>
      </div>
      <aside className="studio-auth-specimen">
        <SampleDeck />
        <div className="auth-specimen-copy">
          <h2>{joining ? 'From files to finished slides.' : 'Pick up where you left off.'}</h2>
          <p>{joining ? 'Choose your sources, review the outline and download an editable PowerPoint.' : 'Your source files, slide drafts and presentations are together in your workspace.'}</p>
        </div>
      </aside>
    </main>
  );
}
