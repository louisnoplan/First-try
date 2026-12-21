import { LIBRARY_LANGUAGE } from '@/domain/library/chapter';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { Icon, type IconName } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { removeLanguage, renameLanguage, useLanguages } from '@/data/languages';
import { languagePath, sameLanguage } from '@/domain/languages';
import { LanguageNameSheet } from './LanguageNameSheet';

function ModeTile({ to, icon, title, text, due, fresh }: { to: string; icon: IconName; title: string; text: string; due: number; fresh: number }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:ring-primary-500 active:scale-[0.99] dark:bg-slate-900 dark:ring-slate-800"
    >
      <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary-600 text-white dark:bg-primary-600">
        <Icon name={icon} className="size-7" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{text}</p>
        <p className="mt-1 text-sm">
          <span className="font-medium text-primary-600 dark:text-primary-400">{due} fällig</span>
          {fresh > 0 && <span className="text-slate-500 dark:text-slate-400"> · {fresh} neu</span>}
        </p>
      </div>
      <Icon name="chevronRight" className="size-5 text-slate-500 group-hover:text-primary-500 dark:text-slate-400" />
    </Link>
  );
}

/** Eine Sprache: Auswahl Vokabeln / Grammatik. */
export function LanguagePage() {
  const { sprache = '' } = useParams();
  const languages = useLanguages();
  const navigate = useNavigate();
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const lang = languages?.find((l) => sameLanguage(l.name, sprache));

  if (languages === undefined) {
    return (
      <>
        <PageHeader title={sprache} back="/sprachen" />
        <div className="mx-auto flex max-w-xl flex-col gap-4 px-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      </>
    );
  }
  if (!lang) {
    return (
      <>
        <PageHeader title="" back="/sprachen" />
        <EmptyState icon="globe" title="Sprache nicht gefunden" action={<Button onClick={() => void navigate('/sprachen', { replace: true })}>Zu den Sprachen</Button>} />
      </>
    );
  }

  const empty = lang.vocabDecks + lang.grammarDecks === 0;
  const base = languagePath(lang.name);

  return (
    <>
      <PageHeader
        title={lang.name}
        back="/sprachen"
        actions={
          <button
            type="button"
            aria-label="Sprache bearbeiten"
            onClick={() => setMenuOpen(true)}
            className="-mr-2 grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <Icon name="more" className="size-7" />
          </button>
        }
      />
      <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 pt-2 pb-8">
        <ModeTile
          to={`${base}/vokabeln`}
          icon="language"
          title="Vokabeln"
          text={`${lang.name} – Deutsch · ${lang.vocabDecks} Stapel`}
          due={lang.stats.vocab.due}
          fresh={lang.stats.vocab.fresh}
        />
        <ModeTile
          to={`${base}/grammatik`}
          icon="grammar"
          title="Grammatik"
          text={
            sameLanguage(lang.name, LIBRARY_LANGUAGE)
              ? `Kapitel laden und Schritt für Schritt lernen · ${lang.grammarDecks} geladen`
              : 'Für diese Sprache gibt es noch keine Grammatik.'
          }
          due={lang.stats.grammar.due}
          fresh={lang.stats.grammar.fresh}
        />
      </div>

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={lang.name}>
        <div className="flex flex-col">
          <button
            type="button"
            className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={() => {
              setMenuOpen(false);
              setRenameOpen(true);
            }}
          >
            <Icon name="pencil" className="size-5" /> Umbenennen
          </button>
          <button
            type="button"
            disabled={!empty}
            className="flex min-h-14 items-center gap-3 rounded-xl px-2 text-left text-red-600 hover:bg-red-50 disabled:text-slate-500 disabled:hover:bg-transparent dark:text-red-400 dark:hover:bg-red-950 dark:disabled:text-slate-500"
            onClick={() => {
              setMenuOpen(false);
              setConfirmRemove(true);
            }}
          >
            <Icon name="trash" className="size-5" />
            <span>
              Entfernen
              {!empty && <span className="block text-sm">Erst möglich, wenn die Sprache keine Stapel mehr hat.</span>}
            </span>
          </button>
        </div>
      </Sheet>

      <LanguageNameSheet
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Sprache umbenennen"
        initial={lang.name}
        existing={languages.map((l) => l.name)}
        submitLabel="Speichern"
        onSubmit={async (name) => {
          const saved = await renameLanguage(lang.name, name);
          void navigate(languagePath(saved), { replace: true });
        }}
      />
      <ConfirmDialog
        open={confirmRemove}
        title="Sprache entfernen?"
        confirmLabel="Entfernen"
        danger
        onConfirm={() => {
          void removeLanguage(lang.name)
            .then(() => {
              setConfirmRemove(false);
              void navigate('/sprachen', { replace: true });
              toast({ message: `„${lang.name}“ entfernt` });
            })
            .catch((e: unknown) => toast({ message: e instanceof Error ? e.message : 'Entfernen fehlgeschlagen.' }));
        }}
        onCancel={() => setConfirmRemove(false)}
      >
        „{lang.name}“ wird aus der Liste entfernt.
      </ConfirmDialog>
    </>
  );
}
