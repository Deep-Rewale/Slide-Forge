import { Outlet } from 'react-router-dom';
import Logo from '../components/ui/Logo.jsx';

/** Centered card layout for sign-in and registration. */
export default function AuthLayout() {
  return (
    <div className="relative flex min-h-screen flex-col bg-paper">
      {/* Subtle grid texture — decorative only, kept far behind content. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.5]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(10,13,18,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(10,13,18,0.05) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 0%, black 40%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 0%, black 40%, transparent 100%)',
        }}
      />

      <header className="relative z-10 px-5 py-6 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Logo />
          <a href="/" className="text-sm font-medium text-ink-500 transition-colors hover:text-ink-900">
            ← Back to site
          </a>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
        <div className="w-full max-w-[26rem]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
