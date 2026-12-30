import { Link } from 'react-router-dom';
import Logo from '../ui/Logo.jsx';
import { useAppearance } from '../ui/Appearance.jsx';
import { Icon, IconButton } from '../dashboard/Controls.jsx';
import '../dashboard/dashboard.css';
import './processing.css';

export default function PlanningFrame({ projectId, children }) {
  const [mode, setMode] = useAppearance();
  return <div className="d4-review-page" data-dashboard={mode}>
    <header className="db-top d41-workspace-top">
      <div>
        <Logo to="/dashboard" className="db-logo" size="sm" />
        <nav aria-label="Planning workspace">
          <Icon name="chevron" size={14} />
          <Link to={projectId ? `/projects/${projectId}` : '/dashboard'}>{projectId ? 'Source Studio' : 'Projects'}</Link>
        </nav>
        <div className="db-switch" role="group" aria-label="Workspace appearance">
          {['light', 'dark', 'system'].map(appearance => <IconButton key={appearance} icon={appearance}
            label={`${appearance[0].toUpperCase()}${appearance.slice(1)} mode`} aria-pressed={mode === appearance}
            onClick={() => setMode(appearance)} />)}
        </div>
      </div>
    </header>
    <main className="db-content d4-review">{children}</main>
  </div>;
}
