import { useRef, useState } from 'react';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { BackupError, exportBackupFile, parseBackup, restoreBackup, type Backup, type BackupSummary } from '@/data/backup';
import { canShareFile, downloadFile, shareFile } from '@/lib/download';

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Komplette Sicherung: exportieren und auf diesem (oder einem neuen) Gerät wiederherstellen. */
export function BackupSettings() {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'export' | 'restore'>();
  const [pending, setPending] = useState<{ backup: Backup; summary: BackupSummary }>();
  const [error, setError] = useState<string>();

  const exportNow = async (share: boolean) => {
    setBusy('export');
    setError(undefined);
    try {
      const file = await exportBackupFile();
      if (share && canShareFile(file)) await shareFile(file, 'Karteikarten-Sicherung');
      else downloadFile(file);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export fehlgeschlagen.');
    } finally {
      setBusy(undefined);
    }
  };

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    setError(undefined);
    try {
      setPending(parseBackup(await file.text()));
    } catch (e) {
      setError(e instanceof BackupError ? e.message : 'Die Datei konnte nicht gelesen werden.');
    }
  };

  const restore = async () => {
    if (!pending) return;
    setBusy('restore');
    try {
      await restoreBackup(pending.backup);
      toast({ message: 'Sicherung wiederhergestellt' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Wiederherstellen fehlgeschlagen.');
    } finally {
      setPending(undefined);
      setBusy(undefined);
    }
  };

  const shareSupported = typeof navigator.canShare === 'function';

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="font-medium">Komplette Sicherung</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Alle Stapel, Karten, Lernstand und Statistik als eine Datei – z. B. für ein neues Handy. Dein Zugangscode ist nicht enthalten.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" loading={busy === 'export'} onClick={() => void exportNow(shareSupported)}>
          Sichern
        </Button>
        <Button variant="secondary" disabled={!!busy} onClick={() => input.current?.click()}>
          Wiederherstellen
        </Button>
      </div>
      <input ref={input} type="file" accept="application/json,.json" className="sr-only" aria-label="Sicherungsdatei wählen" onChange={(e) => void pick(e.target.files?.[0])} />
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={!!pending}
        title="Sicherung wiederherstellen?"
        confirmLabel="Ersetzen"
        danger
        onConfirm={() => void restore()}
        onCancel={() => setPending(undefined)}
      >
        {pending && (
          <>
            Sicherung vom {dateTime(pending.summary.exportedAt)}: {pending.summary.decks} Stapel, {pending.summary.cards} Karten, {pending.summary.answers} Antworten.
            <br />
            <strong>Alle Daten auf diesem Gerät werden dadurch ersetzt.</strong>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}
