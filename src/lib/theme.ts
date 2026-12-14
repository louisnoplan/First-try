import { useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';

/**
 * Das Theme liegt bewusst in localStorage (nicht in IndexedDB):
 * index.html liest es synchron vor dem ersten Rendern, damit der
 * Dark Mode nicht weiß aufblitzt.
 */
const KEY = 'theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function getThemePreference(): ThemePreference {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

export function applyTheme(pref: ThemePreference): void {
  const dark = pref === 'dark' || (pref === 'system' && media().matches);
  document.documentElement.classList.toggle('dark', dark);
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute('content', dark ? '#020617' : '#2563eb'));
}

export function useTheme(): [ThemePreference, (p: ThemePreference) => void] {
  const [pref, setPref] = useState<ThemePreference>(getThemePreference);

  useEffect(() => {
    applyTheme(pref);
    if (pref !== 'system') return;
    const mq = media();
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [pref]);

  const update = (p: ThemePreference) => {
    localStorage.setItem(KEY, p);
    setPref(p);
  };
  return [pref, update];
}
