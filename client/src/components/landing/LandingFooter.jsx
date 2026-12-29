import { Link } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';
import Logo from '../ui/Logo.jsx';
import { sections } from './landingContent.js';
import landscape from './assets/footer-meadow.webp';
import './footer.css';

const resources = [['Source verification', '#source-verification'], ['Supported files', '#supported-files']];

export default function LandingFooter({ createPath, accountPath, accountLabel }) {
  return (
    <footer className="forge-footer" id="footer">
      <div className="forge-footer-main forge-container">
        <div className="forge-footer-brand">
          <Logo to="#landing-main" reloadDocument />
          <p>Turn documents, spreadsheets, and images into editable presentations with source references you can review.</p>
        </div>
        <nav className="forge-footer-links" aria-label="Footer">
          <div>
            <h2>Product</h2>
            <ul>
              {sections.map(([label, href]) => <li key={href}><a href={href}><span className="forge-nav-label">{label}</span></a></li>)}
            </ul>
          </div>
          <div>
            <h2>Resources</h2>
            <ul>
              {resources.map(([label, href]) => <li key={href}><a href={href}><span className="forge-nav-label">{label}</span></a></li>)}
            </ul>
          </div>
          <div>
            <h2>Account</h2>
            <ul>
              {createPath !== accountPath && (
                <li><Link to={createPath}><span className="forge-nav-label">Create a presentation</span></Link></li>
              )}
              <li><Link to={accountPath}><span className="forge-nav-label">{accountLabel}</span></Link></li>
            </ul>
          </div>
        </nav>
      </div>
      <div className="forge-footer-landscape" aria-hidden="true">
        <img className="forge-footer-photo" src={landscape} alt="" width="2172" height="724" loading="lazy" decoding="async" />
      </div>
      <div className="forge-footer-bottom forge-container">
        <p>© {new Date().getFullYear()} SlideForge</p>
        <a href="#signal-title"><span className="forge-nav-label">Back to top</span><ArrowUp size={16} aria-hidden="true" /></a>
      </div>
    </footer>
  );
}
