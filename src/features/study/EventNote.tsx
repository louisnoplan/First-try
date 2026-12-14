import type { ProgressEvent } from '@/domain/srs/answer';

const TEXT: Partial<Record<ProgressEvent, string>> = {
  'to-write': 'Stark! Ab jetzt schreibst du diese Karte selbst.',
  'to-review': 'Gelernt! Die Karte kommt jetzt in die Wiederholung.',
  'back-to-mc': 'Die Karte geht zurück zur Auswahl.',
  'back-to-write': 'Die Karte geht zurück zum Schreiben.',
};

export function EventNote({ events }: { events: ProgressEvent[] }) {
  const text = events.map((e) => TEXT[e]).find(Boolean);
  if (!text) return null;
  const good = events.includes('to-write') || events.includes('to-review');
  return (
    <p
      role="status"
      className={`rounded-xl px-4 py-2 text-center text-sm font-medium ${good ? 'bg-primary-50 text-primary-800 dark:bg-slate-800 dark:text-primary-200' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
    >
      {text}
    </p>
  );
}
