import { useState } from 'react';
import Logo from '../ui/Logo.jsx';
import { ButtonLink } from '../ui/Button.jsx';
import { useAuth } from '../../hooks/useAuth.js';

const NAV_LINKS = [
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'Features', href: '/#features' },
  { label: 'FAQ', href: '/#faq' },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const accountPath = isAuthenticated ? '/dashboard' : '/login';
  const accountLabel = isAuthenticated ? 'Dashboard' : 'Sign in';
  const createPath = isAuthenticated ? '/dashboard' : '/register';

  return (
    <header className="sticky top-0 z-40 border-b border-ink-100 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <Logo />
        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
          {NAV_LINKS.map(({ label, href }) => (
            <a key={href} href={href} className="text-sm font-medium text-ink-600 transition-colors hover:text-ink-950">{label}</a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <ButtonLink to={accountPath} variant={isAuthenticated ? 'secondary' : 'ghost'} size="sm">{accountLabel}</ButtonLink>
          <ButtonLink to={createPath} size="sm">Create presentation</ButtonLink>
        </div>
        <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-ink-200 text-ink-700 md:hidden"
          aria-expanded={menuOpen} aria-controls="mobile-menu" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
            <path d={menuOpen ? 'm6 6 12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {menuOpen && (
        <div id="mobile-menu" className="border-t border-ink-100 bg-paper px-5 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {NAV_LINKS.map(({ label, href }) => (
              <a key={href} href={href} onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50">{label}</a>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-ink-100 pt-3">
            <ButtonLink onClick={() => setMenuOpen(false)} to={accountPath} variant="secondary" size="sm">{accountLabel}</ButtonLink>
            <ButtonLink onClick={() => setMenuOpen(false)} to={createPath} size="sm">Create presentation</ButtonLink>
          </div>
        </div>
      )}
    </header>
  );
}
