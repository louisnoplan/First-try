import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from './Button';

/** Hinweis, wenn eine neue App-Version bereitsteht. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Regelmäßig nach Updates schauen, solange die App offen ist
      if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000);
    },
  });

  if (!needRefresh) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-4 bottom-24 z-30 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 p-4 text-white shadow-lg dark:bg-slate-800"
    >
      <p className="flex-1 text-sm">Eine neue Version ist verfügbar.</p>
      <Button variant="ghost" className="text-slate-300! hover:bg-slate-700!" onClick={() => setNeedRefresh(false)}>
        Später
      </Button>
      <Button onClick={() => void updateServiceWorker(true)}>Aktualisieren</Button>
    </div>
  );
}
