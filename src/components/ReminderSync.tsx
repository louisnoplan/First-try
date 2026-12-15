import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/data/db';
import { useAppSetting } from '@/data/appSettings';
import { syncReminderState } from '@/data/reminders';

const sync = () => void syncReminderState().catch((e: unknown) => console.warn('Erinnerung: Lernstand nicht gemeldet', e));

/**
 * Meldet dem Server den Lernstand (gelernt heute?, Serie, fällige Karten), wenn
 * Erinnerungen an sind: beim Start, nach neuen Antworten und beim Verlassen der App.
 */
export function ReminderSync() {
  const endpoint = useAppSetting('reminderEndpoint');
  const answers = useLiveQuery(() => db.reviewLog.count(), []);

  useEffect(() => {
    if (!endpoint) return;
    const onVisibility = () => sync();
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [endpoint]);

  // nach neuen Antworten kurz warten, damit nicht jede einzelne Antwort gemeldet wird
  useEffect(() => {
    if (!endpoint || answers === undefined) return;
    const t = setTimeout(sync, 4000);
    return () => clearTimeout(t);
  }, [endpoint, answers]);

  return null;
}
