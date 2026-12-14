import { useOnline } from '@/lib/useOnline';
import { Icon } from './Icon';

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="pt-safe flex items-center justify-center gap-2 bg-slate-800 px-4 py-2 text-sm text-white dark:bg-slate-800"
    >
      <Icon name="cloudOff" className="size-4" />
      Offline – Lernen geht weiter, KI-Funktionen sind pausiert.
    </div>
  );
}
