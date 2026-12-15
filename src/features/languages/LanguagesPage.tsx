import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { Icon } from '@/components/Icon';
import { Fab } from '@/components/Fab';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { addLanguage, useLanguages, type LanguageSummary } from '@/data/languages';
import { languageInfo, languagePath } from '@/domain/languages';
import { LanguageNameSheet } from './LanguageNameSheet';

function LanguageRow({ lang }: { lang: LanguageSummary }) {
  const due = lang.stats.vocab.due + lang.stats.grammar.due;
  const fresh = lang.stats.vocab.fresh + lang.stats.grammar.fresh;
  const parts = [
    `${lang.vocabDecks} Vokabel-${lang.vocabDecks === 1 ? 'Stapel' : 'Stapel'}`,
    `${lang.grammarDecks} Grammatik-${lang.grammarDecks === 1 ? 'Stapel' : 'Stapel'}`,
  ];
  return (
    <li>
      <Link
        to={languagePath(lang.name)}
        className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 transition hover:ring-primary-500 active:scale-[0.99] dark:bg-slate-900 dark:ring-slate-800"
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-50 text-sm font-bold text-primary-700 dark:bg-slate-800 dark:text-primary-300">
          {languageInfo(lang.name).short}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{lang.name}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{parts.join(' · ')}</p>
          {(due > 0 || fresh > 0) && (
            <p className="text-sm">
              <span className="font-medium text-primary-600 dark:text-primary-400">{due} fällig</span>
              {fresh > 0 && <span className="text-slate-500 dark:text-slate-400"> · {fresh} neu</span>}
            </p>
          )}
        </div>
        <Icon name="chevronRight" className="size-5 shrink-0 text-slate-500 dark:text-slate-400" />
      </Link>
    </li>
  );
}

export function LanguagesPage() {
  const languages = useLanguages();
  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);

  return (
    <>
      <PageHeader title="Sprachen" back="/" />
      <div className="mx-auto max-w-xl px-4 pb-24">
        {languages === undefined ? (
          <div className="flex flex-col gap-3 pt-2">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : languages.length === 0 ? (
          <EmptyState
            icon="globe"
            title="Noch keine Sprache"
            text="Lege eine Sprache an, z. B. Englisch oder Französisch."
            action={<Button onClick={() => setAddOpen(true)}>Sprache hinzufügen</Button>}
          />
        ) : (
          <ul className="flex flex-col gap-3 pt-2">
            {languages.map((l) => (
              <LanguageRow key={l.name} lang={l} />
            ))}
          </ul>
        )}
      </div>
      {(languages?.length ?? 0) > 0 && <Fab label="Sprache" onClick={() => setAddOpen(true)} />}
      <LanguageNameSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Sprache hinzufügen"
        existing={languages?.map((l) => l.name) ?? []}
        submitLabel="Hinzufügen"
        onSubmit={async (name) => {
          const saved = await addLanguage(name);
          void navigate(languagePath(saved));
        }}
      />
    </>
  );
}
