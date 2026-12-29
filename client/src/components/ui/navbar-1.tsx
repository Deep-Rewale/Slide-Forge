"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { motionTiming } from './motionTiming';

type NavbarProps = {
  brand?: ReactNode;
  links?: readonly (readonly [label: string, href: string])[];
  current?: string | null;
  actions?: ReactNode;
  account?: ReactNode;
  cta?: ReactNode;
};

let visited = false;

// The zero-prop version is the supplied example. The homepage supplies its router links and logo.
export function Navbar1({
  brand = <span className="size-8 rounded-full bg-linear-to-br from-[#ff9966] to-[#ff5e62]" />,
  links = [['Home', '#'], ['Pricing', '#'], ['Docs', '#'], ['Projects', '#']],
  current, actions, account,
  cta = <a href="#" className="rounded-full bg-black px-5 py-2 text-center text-sm text-white hover:bg-gray-800">Get Started</a>,
}: NavbarProps) {
  const [panel, setPanel] = useState<'closed' | 'open' | 'closing'>('closed');
  const isOpen = panel === 'open';
  const close = useCallback(() => setPanel(state => state === 'open' ? 'closing' : state), []);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const menu = useRef<HTMLElement>(null);
  const playback = useRef<Animation | null>(null);
  const [firstVisit] = useState(() => !visited);

  useLayoutEffect(() => {
    visited = true;
    const element = header.current;
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (!firstVisit || !element?.animate || reduced.matches || location.hash || scrollY || document.hidden ||
        !navigation || navigation.type === 'back_forward' || new URL(navigation.name).pathname !== location.pathname) return;

    const { duration, easing } = motionTiming(element);
    const slide = element.animate([
      { opacity: 0, transform: 'translateY(-24px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: duration('enter') + duration('fast') / 2, easing });
    const labels = [...element.querySelectorAll<HTMLElement>(
      '.forge-nav > a span, .forge-nav-links > a, .forge-nav-account, .forge-nav .forge-button > span',
    )].filter(label => label.getClientRects().length > 0);
    const stagger = duration('fast') / 4;
    const entries = [slide, ...labels.map((label, index) => label.animate([
      { opacity: 0, transform: 'translateY(-6px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: duration('state'), delay: stagger * (index + 1), easing, fill: 'backwards' }))];

    // Start on the first paint, even when the initial React commit took an
    // entire frame (WebKit can otherwise start well into the timeline).
    for (const entry of entries) entry.pause();
    const frame = requestAnimationFrame(() => {
      for (const entry of entries) {
        entry.currentTime = 0;
        entry.play();
      }
    });
    const stop = () => {
      cancelAnimationFrame(frame);
      for (const entry of entries) entry.cancel();
    };
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.matches(':focus-visible')) stop();
    };
    const cleanup = () => {
      element.removeEventListener('focusin', onFocus);
      element.removeEventListener('click', stop);
      window.removeEventListener('scroll', stop);
      reduced.removeEventListener('change', stop);
    };
    element.addEventListener('focusin', onFocus);
    element.addEventListener('click', stop);
    window.addEventListener('scroll', stop, { passive: true });
    reduced.addEventListener('change', stop);
    Promise.allSettled(entries.map(entry => entry.finished)).then(cleanup);
    return stop;
  }, [firstVisit]);

  useLayoutEffect(() => {
    const element = menu.current;
    if (!element) {
      playback.current?.cancel();
      playback.current = null;
      return;
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const settle = () => {
      playback.current?.cancel();
      playback.current = null;
      if (!isOpen) setPanel('closed');
    };
    if (reduced.matches || !element.animate || !element.getClientRects().length) {
      settle();
      return;
    }
    // Play the same timeline in either direction, even mid-gesture. Never
    // leave an exiting link in the tab order or delay its navigation.
    const { duration } = motionTiming(element);
    const animation = playback.current ??= element.animate([
      { opacity: 0, transform: 'translateY(-4px)' },
      { opacity: .86, offset: .5 },
      { opacity: 1, transform: 'none' },
    ], { duration: duration('state'), easing: 'ease', fill: 'backwards' });
    if (!isOpen && animation.currentTime === 0) {
      settle();
      return;
    }
    animation.playbackRate = isOpen ? 1 : -duration('state') / duration('fast');
    animation.play();
    animation.onfinish = () => { if (!isOpen) setPanel('closed'); };
    reduced.addEventListener('change', settle);
    return () => {
      animation.onfinish = null;
      reduced.removeEventListener('change', settle);
    };
  }, [isOpen, panel]);

  useEffect(() => {
    // Browsers may blur a display:none link before dispatching resize.
    let focused: HTMLElement | null = null;
    function remember(event: FocusEvent) {
      focused = event.target instanceof HTMLElement && header.current?.contains(event.target) ? event.target : null;
    }
    function forget() {
      if (focused?.getClientRects().length) focused = null;
    }
    function resize() {
      const button = toggle.current;
      if (!button) return;
      const mobile = button.getClientRects().length > 0;
      if (focused?.isConnected && !focused.getClientRects().length) {
        const links = header.current?.querySelectorAll<HTMLAnchorElement>('.forge-nav a');
        const next = mobile ? button : Array.from(links ?? []).find(link =>
          link.getAttribute('href') === focused?.getAttribute('href') && link.textContent === focused?.textContent);
        (next ?? header.current?.querySelector<HTMLElement>('.forge-nav-links [aria-current]') ??
          header.current?.querySelector<HTMLElement>('.forge-nav-links a'))
          ?.focus({ preventScroll: true });
      }
      if (!mobile) close();
    }
    document.addEventListener('focusin', remember);
    document.addEventListener('focusout', forget);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('focusin', remember);
      document.removeEventListener('focusout', forget);
      window.removeEventListener('resize', resize);
    };
  }, [close]);

  useEffect(() => {
    if (!isOpen) return;
    function dismiss(event: Event) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) close();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      toggle.current?.focus({ preventScroll: true });
      close();
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    window.addEventListener('hashchange', close);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      window.removeEventListener('hashchange', close);
    };
  }, [isOpen, close]);

  const items = links.map(([label, href]) => (
    <a key={label} href={href} aria-current={current === href ? 'location' : undefined}
      className="motion-safe:transition-colors hover:text-ink-500">
      <span className="forge-nav-label">{label}</span>
    </a>
  ));

  return (
    <header ref={header} className="forge-header relative z-10 mx-auto w-full max-w-3xl px-4 py-6"
      onClick={event => { if (isOpen && event.target instanceof Element && event.target.closest('a')) close(); }}>
      <div className="forge-nav flex items-center justify-between rounded-full bg-panel px-6 py-3 shadow-lg">
        {brand}
        <nav aria-label="Primary" className="forge-nav-links hidden items-center gap-8 text-sm font-medium md:flex">
          {items}
        </nav>
        <div className="forge-nav-actions hidden items-center gap-4 md:flex">
          {actions}
          {account}
          {cta}
        </div>
        <button className="forge-menu-toggle flex items-center md:hidden" type="button" ref={toggle}
          aria-expanded={isOpen} aria-controls={isOpen ? menuId : undefined}
          aria-label={isOpen ? 'Close menu' : 'Open menu'} onClick={() => isOpen ? close() : setPanel('open')}>
          <Menu aria-hidden="true" />
          <X aria-hidden="true" />
        </button>
      </div>
      {panel !== 'closed' && (
        <nav ref={menu} id={menuId} aria-label="Mobile" data-lenis-prevent inert={!isOpen}
          className="forge-mobile-menu absolute inset-x-4 top-full flex flex-col gap-6 rounded-3xl bg-panel p-6 shadow-lg md:hidden">
          {items}
          {account}
          {cta}
        </nav>
      )}
    </header>
  );
}
