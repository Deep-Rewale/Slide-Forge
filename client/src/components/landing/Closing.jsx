import { Link } from 'react-router-dom';
import StudioIcon from '../ui/StudioIcon.jsx';
import AxonField from './AxonField.jsx';

export default function Closing({ createPath, accountPath, accountLabel }) {
  return (
    <section aria-labelledby="forge-close-title" className="forge-closing">
      <AxonField />
      <div className="forge-container">
        <h2 id="forge-close-title">Start with a file.</h2>
        <div className="forge-hero-actions">
          <Link className="forge-button forge-primary" to={createPath}>Create a presentation <StudioIcon name="arrow" /></Link>
          {createPath !== accountPath && <Link className="forge-button forge-secondary" to={accountPath}>{accountLabel}</Link>}
        </div>
      </div>
    </section>
  );
}
