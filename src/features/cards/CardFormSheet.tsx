import { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/Button';
import { ListInput } from '@/components/ListInput';
import { TextArea, TextField } from '@/components/Field';
import { Icon } from '@/components/Icon';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { cards as cardRepo } from '@/data/repositories';
import {
  applyTermSuggestion,
  applyVocabSuggestion,
  termSuggestable,
  vocabSuggestable,
  termFormFromCard,
  validateTermForm,
  validateVocabForm,
  vocabFormFromCard,
  type CardFormErrors,
  type TermFormValues,
  type VocabFormValues,
} from '@/domain/cardForm';
import { duplicateKey } from '@/domain/io/importPlan';
import type { Card, Deck } from '@/domain/types';
import { suggestFields } from '@/data/assistant';
import { SuggestBar } from './SuggestBar';
import { deckLanguage, languageInfo } from '@/domain/languages';

interface Props {
  open: boolean;
  onClose: () => void;
  deck: Deck;
  /** Gesetzt ⇒ Bearbeiten */
  card?: Card;
  /** Vorhandene Karten des Stapels (für Duplikat-Hinweis) */
  existing: Card[];
}

export function CardFormSheet({ open, onClose, deck, card, existing }: Props) {
  const isVocab = deck.mode === 'vocab';
  const lang = languageInfo(deckLanguage(deck));
  const [vocab, setVocab] = useState<VocabFormValues>(vocabFormFromCard());
  const [term, setTerm] = useState<TermFormValues>(termFormFromCard());
  const [errors, setErrors] = useState<CardFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [formKey, setFormKey] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const formKeyRef = useRef(formKey);
  formKeyRef.current = formKey;
  const latest = useRef({ vocab, term });
  latest.current = { vocab, term };
  const toast = useToast();

  /** KI-Vorschlag holen und nur in leere Felder übernehmen. */
  const suggest = async (): Promise<string[] | null> => {
    const startedFor = formKeyRef.current;
    if (isVocab) {
      const s = await suggestFields({
        mode: 'vocab',
        ...(lang.english !== 'English' && { language: lang.english }),
        en: vocab.en,
        de: vocab.de,
        enParaphrase: vocab.enParaphrase || undefined,
        deParaphrase: vocab.deParaphrase || undefined,
      });
      if (s.mode !== 'vocab' || formKeyRef.current !== startedFor) return null;
      const r = applyVocabSuggestion(latest.current.vocab, s);
      setVocab(r.values);
      setErrors({});
      return r.filled;
    }
    const s = await suggestFields({ mode: 'term', term: term.term, explanation: term.explanation || undefined, aliases: term.aliases });
    if (s.mode !== 'term' || formKeyRef.current !== startedFor) return null;
    const r = applyTermSuggestion(latest.current.term, s);
    setTerm(r.values);
    setErrors({});
    return r.filled;
  };

  const reset = (c?: Card) => {
    setVocab(vocabFormFromCard(c?.kind === 'vocab' ? c : undefined));
    setTerm(termFormFromCard(c?.kind === 'term' ? c : undefined));
    setErrors({});
    setFormKey((k) => k + 1); // setzt Fokus/Autofokus neu
  };

  useEffect(() => {
    if (open) {
      reset(card);
      setSavedCount(0);
    }
  }, [open, card]);

  // Hinweis, falls es die Karte im Stapel schon gibt (blockiert nicht)
  const duplicate = useMemo(() => {
    const keys = new Map(existing.filter((c) => c.id !== card?.id).map((c) => [duplicateKey(c), c]));
    if (isVocab) {
      const en = vocab.en[0]?.trim();
      const de = vocab.de[0]?.trim();
      if (!en || !de) return undefined;
      return keys.get(duplicateKey({ kind: 'vocab', en: [en], de: [de] }));
    }
    if (!term.term.trim()) return undefined;
    return keys.get(duplicateKey({ kind: 'term', term: term.term, explanation: '' }));
  }, [existing, card, isVocab, vocab.en, vocab.de, term.term]);

  const save = async (andNext: boolean) => {
    const result = isVocab ? validateVocabForm(vocab, deck.id) : validateTermForm(term, deck.id);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    try {
      if (card) await cardRepo.update(card.id, result.card);
      else await cardRepo.createMany([result.card]);
      if (andNext) {
        setSavedCount((n) => n + 1);
        reset();
        formRef.current?.scrollTo?.({ top: 0 });
      } else {
        if (!card) toast({ message: 'Karte angelegt' });
        onClose();
      }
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
    toast({ message: 'Karte gelöscht', action: { label: 'Rückgängig', onClick: () => void cardRepo.restore(card.id) } });
  };

  const clearError = (k: keyof CardFormErrors) => errors[k] && setErrors((e) => ({ ...e, [k]: undefined }));

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={card ? 'Karte bearbeiten' : 'Neue Karte'}
        footer={
          card ? (
            <div className="flex gap-3">
              <Button variant="secondary" aria-label="Karte löschen" onClick={() => setConfirmDelete(true)} className="px-4!">
                <Icon name="trash" className="size-5 text-red-600 dark:text-red-400" />
              </Button>
              <Button block loading={saving} onClick={() => void save(false)}>
                Speichern
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-[auto_1fr] gap-3">
              <Button variant="secondary" loading={saving} onClick={() => void save(false)}>
                Speichern
              </Button>
              <Button loading={saving} onClick={() => void save(true)}>
                Speichern & weiter
              </Button>
            </div>
          )
        }
      >
        <form
          key={formKey}
          ref={formRef}
          className="flex flex-col gap-5 pt-1"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save(!card);
          }}
        >
          {savedCount > 0 && (
            <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
              {savedCount} {savedCount === 1 ? 'Karte' : 'Karten'} gespeichert – weiter geht's mit der nächsten.
            </p>
          )}
          {isVocab ? (
            <>
              <ListInput
                label={lang.name}
                lang={lang.code}
                values={vocab.en}
                onChange={(en) => {
                  setVocab((v) => ({ ...v, en }));
                  clearError('en');
                }}
                placeholder={lang.code === 'en' ? 'z. B. contract' : undefined}
                addLabel="Weitere Form"
                error={errors.en}
                autoFocus={!card}
              />
              <ListInput
                label="Deutsch"
                lang="de"
                values={vocab.de}
                onChange={(de) => {
                  setVocab((v) => ({ ...v, de }));
                  clearError('de');
                }}
                placeholder="z. B. Vertrag"
                addLabel="Weitere Übersetzung"
                hint="Alle Übersetzungen werden beim Abfragen als richtig akzeptiert. Groß-/Kleinschreibung zählt. Leer lassen geht, wenn du unten eine Umschreibung einträgst – dann wird nur Wort → Umschreibung abgefragt."
                error={errors.de}
              />
              <SuggestBar key={formKey} enabled={vocabSuggestable(vocab)} run={suggest} />
              <TextArea
                label={`Umschreibung auf ${lang.name} (optional)`}
                lang={lang.code}
                value={vocab.enParaphrase}
                onChange={(e) => {
                  setVocab((v) => ({ ...v, enParaphrase: e.target.value }));
                  clearError('de');
                }}
                placeholder={lang.code === 'en' ? 'z. B. a legally binding agreement between two parties' : undefined}
                hint="Wird mit abgefragt (Wort → Umschreibung, Deutsch → Wort + Umschreibung) – sinngemäß richtig reicht."
                rows={2}
              />
              <TextArea
                label="Deutsche Paraphrase (optional)"
                lang="de"
                value={vocab.deParaphrase}
                onChange={(e) => setVocab((v) => ({ ...v, deParaphrase: e.target.value }))}
                hint="Wird vorerst nicht abgefragt."
                rows={2}
              />
            </>
          ) : (
            <>
              <TextField
                label="Begriff"
                value={term.term}
                onChange={(e) => {
                  setTerm((t) => ({ ...t, term: e.target.value }));
                  clearError('term');
                }}
                placeholder="z. B. Kapitalwert"
                error={errors.term}
                autoFocus={!card}
                enterKeyHint="next"
              />
              <SuggestBar key={formKey} enabled={termSuggestable(term)} run={suggest} />
              <TextArea
                label="Erklärung"
                value={term.explanation}
                onChange={(e) => {
                  setTerm((t) => ({ ...t, explanation: e.target.value }));
                  clearError('explanation');
                }}
                error={errors.explanation}
                rows={5}
              />
              <ListInput
                label="Synonyme / Abkürzungen (optional)"
                values={term.aliases.length ? term.aliases : ['']}
                onChange={(aliases) => setTerm((t) => ({ ...t, aliases }))}
                placeholder="z. B. NPV"
                addLabel="Weiteres Synonym"
              />
              <TextArea
                label="Falsche Antworten für Multiple Choice (optional)"
                value={term.distractors ?? ''}
                onChange={(e) => setTerm((t) => ({ ...t, distractors: e.target.value }))}
                hint="Eine pro Zeile, 2–4 Stück: plausible Verwechslungen, ähnlich lang wie die Erklärung. Fehlen sie, nimmt die App Erklärungen anderer Karten."
                rows={4}
              />
            </>
          )}
          {duplicate && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              Diese Karte gibt es in diesem Stapel schon.
            </p>
          )}
          <button type="submit" hidden />
        </form>
      </Sheet>
      <ConfirmDialog
        open={confirmDelete}
        title="Karte löschen?"
        confirmLabel="Löschen"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      >
        Die Karte und ihr Lernfortschritt werden gelöscht. Du kannst das direkt danach noch rückgängig machen.
      </ConfirmDialog>
    </>
  );
}
