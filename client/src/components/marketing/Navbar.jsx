import { useState } from 'react';
import Logo from '../ui/Logo.jsx';
import { ButtonLink } from '../ui/Button.jsx';
import { useAuth } from '../../hooks/useAuth.js';

const NAV_LINKS = [
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'Features', href: '/#features' },
  { label: 'FAQ', href: '/#faq' },
];

/**
 * Marketing navbar. Anchor links point at landing-page sections; when the
 * user is already on the landing page the browser handles the scroll.
 */
export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { isAuthenticated } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-ink-100 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <Logo />

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="text-sm font-medium text-ink-600 transition-colors hover:text-ink-950"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {isAuthenticated ? (
            <ButtonLink to="/dashboard" variant="secondary" size="sm">
              Dashboard
            </ButtonLink>
          ) : (
            <ButtonLink to="/login" variant="ghost" size="sm">
              Sign in
            </ButtonLink>
          )}
          <ButtonLink to={isAuthenticated ? '/dashboard' : '/register'} size="sm">
            Create presentation
          </ButtonLink>
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-ink-200 text-ink-700 md:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
            {menuOpen ? (
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>

      {menuOpen ? (
        <div id="mobile-menu" className="border-t border-ink-100 bg-paper px-5 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-ink-100 pt-3">
            <ButtonLink to={isAuthenticated ? '/dashboard' : '/login'} variant="secondary" size="sm">
              {isAuthenticated ? 'Dashboard' : 'Sign in'}
            </ButtonLink>
            <ButtonLink to={isAuthenticated ? '/dashboard' : '/register'} size="sm">
              Create presentation
            </ButtonLink>
          </div>
        </div>
      ) : null}
    </header>
  );
}
