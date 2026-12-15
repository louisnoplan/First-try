import { useState } from 'react';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { exportDeck } from '@/data/importExport';
import { canShareFile, downloadFile, shareFile } from '@/lib/download';
import type { Deck } from '@/domain/types';

export function ExportSheet({ open, onClose, deck, cardCount }: { open: boolean; onClose: () => void; deck: Deck; cardCount: number }) {
  const [withProgress, setWithProgress] = useState(false);
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const toast = useToast();
  const shareSupported = typeof navigator.canShare === 'function';

  const run = async (how: 'download' | 'share') => {
    setBusy(how);
    try {
      const file = await exportDeck(deck.id, withProgress, __APP_VERSION__);
      if (how === 'share' && canShareFile(file)) await shareFile(file, deck.name);
      else downloadFile(file);
      onClose();
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Export fehlgeschlagen.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Stapel exportieren"
      footer={
        <div className={`grid gap-3 ${shareSupported ? 'grid-cols-2' : ''}`}>
          {shareSupported && (
            <Button variant="secondary" loading={busy === 'share'} disabled={!!busy} onClick={() => void run('share')}>
              Teilen
            </Button>
          )}
          <Button loading={busy === 'download'} disabled={!!busy} onClick={() => void run('download')}>
            Herunterladen
          </Button>
        </div>
      }
    >
      <p className="text-slate-600 dark:text-slate-300">
        „{deck.name}“ mit {cardCount} {deck.mode === 'grammar' ? (cardCount === 1 ? 'Thema' : 'Themen') : cardCount === 1 ? 'Karte' : 'Karten'} als JSON-Datei – zum Sichern oder um sie
        auf ein anderes Gerät zu übertragen.
      </p>
      <label className="mt-4 flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-1">
        <input
          type="checkbox"
          checked={withProgress}
          onChange={(e) => setWithProgress(e.target.checked)}
          className="size-5 accent-primary-600"
        />
        <span>
          <span className="block font-medium">Lernfortschritt mitexportieren</span>
          <span className="block text-sm text-slate-500 dark:text-slate-400">Stufen, Wiederholungstermine und Scores</span>
        </span>
      </label>
    </Sheet>
  );
}
