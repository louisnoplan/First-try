import { NavLink, Outlet } from 'react-router';
import { Icon, type IconName } from './Icon';
import { UpdatePrompt } from './UpdatePrompt';
import { OfflineBanner } from './OfflineBanner';

const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Start', icon: 'home' },
  { to: '/statistik', label: 'Statistik', icon: 'chart' },
  { to: '/assistent', label: 'Assistent', icon: 'sparkles' },
  { to: '/einstellungen', label: 'Einstellungen', icon: 'settings' },
];

export function AppLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineBanner />
      <main className="flex-1 pb-24">
        <Outlet />
      </main>
      <UpdatePrompt />
      <nav
        aria-label="Hauptnavigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-4">
          {tabs.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                    isActive
                      ? 'text-primary-600 dark:text-primary-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`
                }
              >
                <Icon name={t.icon} />
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
