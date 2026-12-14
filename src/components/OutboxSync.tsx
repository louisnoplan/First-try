import { useEffect } from 'react';
import { processOutbox } from '@/data/outbox';
import { useToast } from './Toast';

/** Arbeitet die KI-Warteschlange ab: beim Start, wenn wieder online und beim Zurückkehren in die App. */
export function OutboxSync() {
  const toast = useToast();
  useEffect(() => {
    const sync = async () => {
      if (!navigator.onLine) return;
      try {
        const { graded } = await processOutbox();
        if (graded > 0) toast({ message: graded === 1 ? '1 Antwort von der KI bewertet' : `${graded} Antworten von der KI bewertet` });
      } catch (e) {
        console.error('Outbox', e);
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && void sync();
    void sync();
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [toast]);
  return null;
}
