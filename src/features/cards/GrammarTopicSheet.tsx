import { useState } from 'react';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { cards as cardRepo } from '@/data/repositories';
import type { GrammarCard } from '@/domain/types';
import { GrammarDetails } from '../study/GrammarDetails';

/**
 * Thema eines eigenen (alten) Grammatik-Stapels ansehen und löschen.
 * Bearbeiten und Anlegen gibt es nicht mehr – Grammatik kommt aus der Bibliothek.
 */
export function GrammarTopicSheet({ open, onClose, card, lang }: { open: boolean; onClose: () => void; card?: GrammarCard; lang?: string }) {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  if (!card) return null;
  const remove = async () => {
    await cardRepo.remove(card.id);
    setConfirm(false);
    onClose();
    toast({ message: `„${card.name}“ gelöscht`, action: { label: 'Rückgängig', onClick: () => void cardRepo.restore(card.id) } });
  };
  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={card.name}
        footer={
          <Button variant="secondary" block onClick={() => setConfirm(true)}>
            Thema löschen
          </Button>
        }
      >
        <GrammarDetails card={card} lang={lang} />
      </Sheet>
      <ConfirmDialog open={confirm} title="Thema löschen?" confirmLabel="Löschen" danger onConfirm={() => void remove()} onCancel={() => setConfirm(false)}>
        „{card.name}“ und der Lernstand dazu werden gelöscht.
      </ConfirmDialog>
    </>
  );
}
