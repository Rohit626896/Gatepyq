'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

type Theme = 'light' | 'dark';
// The new palette starts in light mode; earlier theme choices used the v2 key.
const THEME_STORAGE = 'gatepyq-theme-v3';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light');

  const apply = (value: Theme) => {
    document.documentElement.classList.toggle('dark', value === 'dark');
    document.documentElement.classList.toggle('light', value === 'light');
    setTheme(value);
  };

  useEffect(() => {
    let saved: Theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    try {
      const value = localStorage.getItem(THEME_STORAGE);
      if (value === 'light' || value === 'dark') saved = value;
    } catch {}
    apply(saved);
    const sync = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE) apply(event.newValue === 'dark' ? 'dark' : 'light');
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const choose = (value: Theme) => {
    apply(value);
    try { localStorage.setItem(THEME_STORAGE, value); } catch {}
  };

  return <div className="theme-picker" role="group" aria-label="Color theme">
    <button type="button" className={theme === 'light' ? 'selected' : ''} aria-pressed={theme === 'light'} aria-label="Use light mode" title="Light mode" onClick={() => choose('light')}><Sun size={16}/><span>Light</span></button>
    <button type="button" className={theme === 'dark' ? 'selected' : ''} aria-pressed={theme === 'dark'} aria-label="Use dark mode" title="Dark mode" onClick={() => choose('dark')}><Moon size={16}/><span>Dark</span></button>
  </div>;
}
