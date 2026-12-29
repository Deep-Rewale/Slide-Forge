import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { Icon } from '../dashboard/Controls.jsx';

const key = 'slideforge.dashboard.theme';
const AppearanceContext = createContext(null);

function readMode() {
  try {
    const mode = localStorage.getItem(key);
    if (mode === 'dark' || mode === 'system') return mode;
  } catch { /* Use the default when storage is blocked. */ }
  return 'light';
}

export function AppearanceProvider({ children }) {
  const [mode, setMode] = useState(readMode);
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const dark = mode === 'dark' || (mode === 'system' && systemDark);

  useLayoutEffect(() => {
    document.documentElement.dataset.appearance = mode;
    document.querySelector('meta[name="theme-color"]').content = dark ? '#0d0d0d' : '#ffffff';
  }, [mode, dark]);

  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const change = () => setSystemDark(query.matches);
    const sync = (event) => { if (!event.key || event.key === key) setMode(readMode()); };
    query.addEventListener('change', change);
    window.addEventListener('storage', sync);
    return () => {
      query.removeEventListener('change', change);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function update(next) {
    setMode(next);
    try { localStorage.setItem(key, next); } catch { /* Keep the session setting. */ }
  }

  return <AppearanceContext.Provider value={[mode, update, dark]}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  return useContext(AppearanceContext);
}

export default function Appearance() {
  const [, update, dark] = useAppearance();
  const next = dark ? 'light' : 'dark';
  return <button className="studio-appearance" type="button" title={`Switch to ${next} mode`}
    aria-label={`Switch to ${next} mode`} onClick={() => update(next)}><Icon name={next} /></button>;
}
