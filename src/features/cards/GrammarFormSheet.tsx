import { useEffect, useState } from 'react';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/Button';
import { TextArea, TextField } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { Switch } from '@/components/Switch';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { cards as cardRepo } from '@/data/repositories';
import { grammarFormFromCard, validateGrammarForm, type GrammarFormErrors, type GrammarFormValues } from '@/domain/grammar/form';
import { deckLanguage, languageInfo } from '@/domain/languages';
import type { Deck, GrammarCard } from '@/domain/types';

/** Grammatik-Thema anlegen oder bearbeiten. */
export function GrammarFormSheet({ open, onClose, deck, card }: { open: boolean; onClose: () => void; deck: Deck; card?: GrammarCard }) {
  const [values, setValues] = useState<GrammarFormValues>(grammarFormFromCard());
  const [errors, setErrors] = useState<GrammarFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const toast = useToast();
  const lang = languageInfo(deckLanguage(deck));

  useEffect(() => {
    if (open) {
      setValues(grammarFormFromCard(card));
      setErrors({});
    }
  }, [open, card]);

  const set = (key: keyof GrammarFormErrors) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const save = async () => {
    const r = validateGrammarForm(values, deck.id, card);
    if (!r.ok) return setErrors(r.errors);
    setSaving(true);
    try {
      if (card) await cardRepo.update(card.id, r.card);
      else {
        await cardRepo.createMany([r.card]);
        toast({ message: 'Thema angelegt' });
      }
      onClose();
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Speichern fehlgeschlagen.' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!card) return;
    await cardRepo.remove(card.id);
    setConfirmDelete(false);
    onClose();
    toast({ message: 'Thema gelöscht', action: { label: 'Rückgängig', onClick: () => void cardRepo.restore(card.id) } });
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={card ? 'Thema bearbeiten' : 'Neues Thema'}
        footer={
          <div className="flex gap-3">
            {card && (
              <Button variant="secondary" aria-label="Thema löschen" onClick={() => setConfirmDelete(true)} className="px-4!">
                <Icon name="trash" className="size-5 text-red-600 dark:text-red-400" />
              </Button>
            )}
            <Button block loading={saving} onClick={() => void save()}>
              Speichern
            </Button>
          </div>
        }
      >
        <form
          className="flex flex-col gap-5 pt-1"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <TextField label="Name" value={values.name} onChange={set('name')} placeholder="z. B. Simple Present" error={errors.name} autoFocus={!card} />
          <TextArea label="Wofür?" value={values.use} onChange={set('use')} placeholder="z. B. Gewohnheiten, Fakten, Fahrpläne" error={errors.use} rows={2} />
          <TextArea label="Bildung" value={values.form} onChange={set('form')} placeholder="z. B. Grundform; bei he/she/it + -s" error={errors.form} rows={2} />
          <TextField
            label="Signalwörter (optional)"
            lang={lang.code}
            value={values.signalWords}
            onChange={set('signalWords')}
            placeholder="z. B. always, usually, every day"
            hint="Mit Komma trennen."
          />
          <TextArea
            label="Beispielsätze (optional)"
            lang={lang.code}
            value={values.examples}
            onChange={set('examples')}
            placeholder="She works in London. | Sie arbeitet in London."
            hint="Ein Satz pro Zeile, Übersetzung nach „|“. Werden beim Kennenlernen gezeigt und beim Zuordnen abgefragt."
            rows={3}
            spellCheck={false}
          />
          <TextArea
            label="Lückensätze (optional)"
            lang={lang.code}
            value={values.gaps}
            onChange={set('gaps')}
            error={errors.gaps}
            placeholder="He ___ football every Sunday. | plays | is playing; played | (play)"
            hint="Pro Zeile: Satz mit ___ | Lösung | falsche Auswahl mit „;“ (für Multiple Choice) | Hinweis. Die letzten beiden sind optional."
            rows={3}
            spellCheck={false}
          />
          <TextArea
            label={`Übersetzungssätze (optional)`}
            value={values.translate}
            onChange={set('translate')}
            error={errors.translate}
            placeholder={`Ich trinke jeden Morgen Kaffee. | I drink coffee every morning.`}
            hint={`Pro Zeile: deutscher Satz | Lösung auf ${lang.name} (weitere mit „;“). Die KI bewertet deine Übersetzung.`}
            rows={3}
            spellCheck={false}
          />
          <TextArea
            label="Fehler korrigieren / umformen (optional)"
            lang={lang.code}
            value={values.fixes}
            onChange={set('fixes')}
            error={errors.fixes}
            placeholder="She work here. | She works here. | he / she / it + -s"
            hint="Pro Zeile: falscher Satz | richtiger Satz (weitere mit „;“) | Warum | Aufgabe, z. B. „Make it a question“. Die letzten beiden sind optional."
            rows={3}
            spellCheck={false}
          />
          <Switch
            checked={values.strict}
            onChange={(strict) => setValues((v) => ({ ...v, strict }))}
            label="Streng prüfen"
            hint="Groß-/Kleinschreibung und Satzzeichen zählen – für Kommas, Großschreibung, Zahlen."
          />
          <button type="submit" hidden />
        </form>
      </Sheet>
      <ConfirmDialog
        open={confirmDelete}
        title="Thema löschen?"
        confirmLabel="Löschen"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      >
        Das Thema und sein Lernfortschritt werden gelöscht. Du kannst das direkt danach noch rückgängig machen.
      </ConfirmDialog>
    </>
  );
}
