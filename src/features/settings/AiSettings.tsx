import { useEffect, useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Switch } from '@/components/Switch';
import { setAppSetting, useAppSetting } from '@/data/appSettings';
import { pingAi } from '@/data/aiGrading';
import { processOutbox, useOutboxCount } from '@/data/outbox';
import { AiRequestError } from '@/lib/aiClient';
import { useOnline } from '@/lib/useOnline';
import { useToast } from '@/components/Toast';
import { createGuestCode, GUEST_DAYS, isGuestCode, lastValidDay, parseGuestCode } from '../../../api/_lib/guestCode';

const longDate = (d: Date) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Hinweis zu einem gespeicherten Gast-Code: gültig bis … / abgelaufen */
function guestNote(code: string): string | null {
  const g = parseGuestCode(code);
  if (!g) return null;
  return Date.now() >= g.expiresAt.getTime() ? `Gast-Code – abgelaufen am ${longDate(lastValidDay(g))}.` : `Gast-Code – gültig bis ${longDate(lastValidDay(g))}.`;
}

/** Gast-Code erstellen: zweiter Zugangscode, der nach 30 Tagen nicht mehr funktioniert. */
function GuestCode({ accessCode }: { accessCode: string }) {
  const toast = useToast();
  const [guest, setGuest] = useState<{ code: string; validUntil: Date }>();
  const [error, setError] = useState<string>();

  const create = async () => {
    setError(undefined);
    try {
      setGuest(await createGuestCode(accessCode));
    } catch {
      setError('Der Gast-Code konnte nicht erstellt werden (sichere Verbindung nötig).');
    }
  };

  const copy = async () => {
    if (!guest) return;
    try {
      await navigator.clipboard.writeText(guest.code);
      toast({ message: 'Gast-Code kopiert' });
    } catch {
      toast({ message: 'Kopieren ging nicht – bitte markieren und selbst kopieren.' });
    }
  };

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
      <div>
        <p className="font-medium">Gast-Code</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Ein zweiter Zugangscode für andere, der nach {GUEST_DAYS} Tagen von selbst nicht mehr funktioniert. Deinen eigenen Code verrätst du dabei nicht. Alle Gast-Codes
          sperrst du, indem du deinen Zugangscode in Vercel änderst.
        </p>
      </div>
      {guest ? (
        <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
          <p className="font-mono text-lg font-semibold tracking-wide break-all select-all">{guest.code}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">Gültig bis einschließlich {longDate(guest.validUntil)}.</p>
          <Button variant="secondary" onClick={() => void copy()}>
            Kopieren
          </Button>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => void create()}>
          Gast-Code erstellen ({GUEST_DAYS} Tage)
        </Button>
      )}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}

type Status = { kind: 'idle' } | { kind: 'checking' } | { kind: 'ok' } | { kind: 'error'; message: string };

export function AiSettings() {
  const enabled = useAppSetting('aiGrading');
  const saved = useAppSetting('accessCode');
  const [code, setCode] = useState(saved);
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [syncing, setSyncing] = useState(false);
  const pending = useOutboxCount();
  const online = useOnline();
  const inputId = useId();

  useEffect(() => setCode(saved), [saved]);

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    const value = code.trim();
    await setAppSetting('accessCode', value);
    if (!value) return setStatus({ kind: 'idle' });
    setStatus({ kind: 'checking' });
    try {
      await pingAi(value);
      setStatus({ kind: 'ok' });
    } catch (err) {
      setStatus({ kind: 'error', message: err instanceof AiRequestError ? err.message : 'Unbekannter Fehler.' });
    }
  };

  const sync = async () => {
    setSyncing(true);
    try {
      const res = await processOutbox();
      if (res.stoppedBy) setStatus({ kind: 'error', message: res.stoppedBy.message });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Switch
        label="KI-Bewertung"
        hint="Synonyme, Umschreibungen und Erklärungen bewertet Claude. Aus: Du schätzt dich selbst ein."
        checked={enabled}
        onChange={(v) => void setAppSetting('aiGrading', v)}
      />
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Zugangscode
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              id={inputId}
              type={show ? 'text' : 'password'}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setStatus({ kind: 'idle' });
              }}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Deinen Code eingeben"
              className="w-full rounded-xl bg-white py-3 pr-18 pl-4 text-base ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500 focus:outline-none dark:bg-slate-950 dark:ring-slate-700"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute inset-y-0 right-0 grid w-16 place-items-center text-xs font-medium text-slate-500 dark:text-slate-400"
              aria-label={show ? 'Code verbergen' : 'Code anzeigen'}
            >
              {show ? 'Aus' : 'Zeigen'}
            </button>
          </div>
          <Button type="submit" loading={status.kind === 'checking'} disabled={!online && !!code.trim()}>
            {code.trim() ? 'Prüfen' : 'Speichern'}
          </Button>
        </div>
        <p role="status" className="text-sm">
          {status.kind === 'ok' && (
            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <Icon name="check" className="size-4" /> Verbunden – die KI-Bewertung ist bereit.
            </span>
          )}
          {status.kind === 'error' && <span className="text-red-600 dark:text-red-400">{status.message}</span>}
          {status.kind === 'idle' && (
            <span className="text-slate-500 dark:text-slate-400">
              {saved ? (guestNote(saved) ?? 'Code gespeichert (nur auf diesem Gerät).') : 'Den Code legst du beim Einrichten des Servers selbst fest.'}
              {!online && ' Zum Prüfen brauchst du Internet.'}
            </span>
          )}
        </p>
      </form>
      {saved && !isGuestCode(saved) && <GuestCode accessCode={saved} />}
      {pending > 0 && (
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="text-sm">
            {pending === 1 ? '1 Antwort wartet' : `${pending} Antworten warten`} auf die KI-Bewertung.
          </p>
          <Button variant="secondary" loading={syncing} disabled={!online || !saved} onClick={() => void sync()}>
            Jetzt bewerten
          </Button>
        </div>
      )}
    </div>
  );
}
