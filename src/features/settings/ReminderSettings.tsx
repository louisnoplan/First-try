import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/Button';
import { Switch } from '@/components/Switch';
import { useAppSetting } from '@/data/appSettings';
import { changeReminderTime, disableReminders, enableReminders, pushSupport, sendTestReminder, type PushSupport } from '@/data/reminders';
import { AiRequestError } from '@/lib/aiClient';
import { useOnline } from '@/lib/useOnline';

type Status = { tone: 'ok' | 'error'; text: string } | undefined;

const message = (e: unknown) => (e instanceof AiRequestError || e instanceof Error ? e.message : 'Unbekannter Fehler.');

const SUPPORT_TEXT: Record<Exclude<PushSupport, 'supported'>, string> = {
  unsupported: 'Dieser Browser kann keine Benachrichtigungen empfangen.',
  'ios-install':
    'Auf dem iPhone/iPad gibt es Benachrichtigungen nur für die installierte App: In Safari auf „Teilen“ → „Zum Home-Bildschirm“ tippen und die App von dort öffnen.',
  denied: 'Benachrichtigungen sind für diese App blockiert. Erlaube sie in den Browser- bzw. Systemeinstellungen und lade die Seite neu.',
};

export function ReminderSettings() {
  const code = useAppSetting('accessCode');
  const endpoint = useAppSetting('reminderEndpoint');
  const savedTime = useAppSetting('reminderTime');
  const [time, setTime] = useState(savedTime);
  const [busy, setBusy] = useState<'toggle' | 'time' | 'test'>();
  const [status, setStatus] = useState<Status>();
  const [support, setSupport] = useState<PushSupport>(() => pushSupport());
  const online = useOnline();
  const timeId = useId();
  const enabled = !!endpoint;

  useEffect(() => setTime(savedTime), [savedTime]);

  const run = async (kind: 'toggle' | 'time' | 'test', fn: () => Promise<void>, ok?: string) => {
    setBusy(kind);
    setStatus(undefined);
    try {
      await fn();
      if (ok) setStatus({ tone: 'ok', text: ok });
    } catch (e) {
      setStatus({ tone: 'error', text: message(e) });
      setSupport(pushSupport());
    } finally {
      setBusy(undefined);
    }
  };

  if (support !== 'supported' && !enabled) {
    return <p className="text-sm text-slate-600 dark:text-slate-300">{SUPPORT_TEXT[support]}</p>;
  }
  if (!code && !enabled) {
    return (
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Erinnerungen laufen über deinen Server. Trag zuerst oben unter „KI“ deinen Zugangscode ein.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Switch
        label="Tägliche Erinnerung"
        hint="Nur an Tagen, an denen du noch nicht gelernt hast."
        checked={enabled}
        disabled={!!busy || !online}
        onChange={(on) =>
          void run(
            'toggle',
            () => (on ? enableReminders(time) : disableReminders()),
            on ? `Eingeschaltet – du wirst um ${time} Uhr erinnert.` : 'Ausgeschaltet.',
          )
        }
      />
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={timeId} className="flex-1">
          <span className="block font-medium">Uhrzeit</span>
          <span className="block text-sm text-slate-500 dark:text-slate-400">Bis zu 15 Minuten später, je nach Zeitdienst.</span>
        </label>
        <input
          id={timeId}
          type="time"
          value={time}
          step={900}
          disabled={!!busy}
          onChange={(e) => setTime(e.target.value)}
          onBlur={() => {
            if (!time || time === savedTime) return;
            void run('time', () => changeReminderTime(time), enabled ? `Gespeichert – Erinnerung um ${time} Uhr.` : undefined);
          }}
          className="min-h-11 rounded-xl bg-white px-3 tabular-nums ring-1 ring-slate-300 dark:bg-slate-950 dark:ring-slate-700"
        />
      </div>
      {enabled && (
        <Button variant="secondary" loading={busy === 'test'} disabled={!online} onClick={() => void run('test', sendTestReminder, 'Testnachricht verschickt – sie sollte gleich erscheinen.')}>
          Testnachricht senden
        </Button>
      )}
      {!online && <p className="text-sm text-slate-500 dark:text-slate-400">Zum Ändern brauchst du Internet.</p>}
      {status && (
        <p role="status" className={`text-sm ${status.tone === 'error' ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}`}>
          {status.text}
        </p>
      )}
    </div>
  );
}
