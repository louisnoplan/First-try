import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { useDismissToast } from '@/components/Toast';
import { useDeckCards, useDeckSummary } from '@/data/hooks';
import { browseAnswer, browseCurrent, browseFinished, browseTotal, startBrowse, type BrowseState } from '@/domain/browse';
import type { Card } from '@/domain/types';
import { shuffle } from '@/lib/random';
import { deckLanguage, languageInfo } from '@/domain/languages';
import { GrammarDetails } from './GrammarDetails';

function Front({ card, lang }: { card: Card; lang?: string }) {
  if (card.kind === 'grammar') return <p className="text-3xl leading-tight font-semibold break-words">{card.name}</p>;
  if (card.kind === 'term')
    return (
      <>
        <p className="text-3xl leading-tight font-semibold break-words">{card.term}</p>
        {card.aliases && card.aliases.length > 0 && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">auch: {card.aliases.join(', ')}</p>}
      </>
    );
  // Ohne Deutsch: Wort vorn, Umschreibung hinten
  if (!card.de.length)
    return (
      <p lang={lang} className="text-3xl leading-tight font-semibold break-words">
        {card.en.join(', ')}
      </p>
    );
  return (
    <p lang="de" className="text-3xl leading-tight font-semibold break-words">
      {card.de.join(', ')}
    </p>
  );
}

function Back({ card, lang }: { card: Card; lang?: string }) {
  if (card.kind === 'grammar')
    return (
      <div className="w-full self-stretch">
        <GrammarDetails card={card} lang={lang} compact />
      </div>
    );
  if (card.kind === 'term') return <p className="text-lg leading-relaxed whitespace-pre-wrap">{card.explanation}</p>;
  return (
    <div className="space-y-3">
      {card.de.length > 0 && (
        <p lang={lang} className="text-3xl leading-tight font-semibold break-words">
          {card.en.join(', ')}
        </p>
      )}
      {card.enParaphrase && (
        <p lang={lang} className="text-slate-600 dark:text-slate-300">
          {card.enParaphrase}
        </p>
      )}
      {card.deParaphrase && (
        <p lang="de" className="text-sm text-slate-500 dark:text-slate-400">
          {card.deParaphrase}
        </p>
      )}
    </div>
  );
}

/** Freies Durchblättern eines Stapels – ohne Einfluss auf den Lernfortschritt. */
export function BrowsePage() {
  const [params] = useSearchParams();
  const deckId = params.get('stapel') ?? undefined;
  const summary = useDeckSummary(deckId);
  const cardLang = summary?.deck.mode === 'terms' ? undefined : languageInfo(summary ? deckLanguage(summary.deck) : undefined).code;
  const deckCards = useDeckCards(deckId);
  const navigate = useNavigate();
  const dismissToast = useDismissToast();
  useEffect(dismissToast, [dismissToast]);

  const [state, setState] = useState<BrowseState | null>(null);
  const [flipped, setFlipped] = useState(false);
  const cardsById = useMemo(() => new Map((deckCards?.cards ?? []).map((c) => [c.id, c])), [deckCards]);

  // Einmalig beim Laden mischen; spätere Änderungen der Karten verändern die Runde nicht
  useEffect(() => {
    if (deckCards && !state) setState(startBrowse(shuffle(deckCards.cards.map((c) => c.id))));
  }, [deckCards, state]);

  const backPath = deckId ? `/stapel/${deckId}` : '/';
  const leave = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) void navigate(-1);
    else void navigate(backPath, { replace: true });
  };

  const answer = (known: boolean) => {
    setFlipped(false);
    setState((s) => (s ? browseAnswer(s, known) : s));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!state || browseFinished(state) || (e.target as HTMLElement).closest('input, textarea')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!flipped) setFlipped(true);
        else answer(true);
      } else if (flipped && e.key === 'ArrowLeft') answer(false);
      else if (flipped && e.key === 'ArrowRight') answer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const currentId = state ? browseCurrent(state) : undefined;
  const card = currentId ? cardsById.get(currentId) : undefined;
  // Karte wurde während des Durchblätterns gelöscht ⇒ überspringen
  useEffect(() => {
    if (currentId && deckCards && !cardsById.has(currentId)) setState((s) => (s ? browseAnswer(s, true) : s));
  }, [currentId, deckCards, cardsById]);
  const done = state ? browseFinished(state) : false;
  const progress = state && state.queue.length ? state.index / state.queue.length : 0;

  let body;
  if (summary === null) body = <EmptyState icon="layers" title="Stapel nicht gefunden" action={<Button onClick={() => navigate('/', { replace: true })}>Zur Startseite</Button>} />;
  else if (!state || summary === undefined) body = <Skeleton className="h-80" />;
  else if (state.queue.length === 0) body = <EmptyState icon="layers" title="Keine Karten" text="Dieser Stapel ist noch leer." action={<Button onClick={leave}>Zurück</Button>} />;
  else if (done) {
    const total = browseTotal(state);
    body = (
      <div className="flex flex-1 flex-col gap-6">
        <div className="pt-6 text-center">
          <div className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-slate-900 dark:text-primary-400">
            <Icon name="check" className="size-8" />
          </div>
          <h2 className="text-2xl font-semibold">Durchgeblättert</h2>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            {total - state.again.length} von {total} {total === 1 ? 'Karte' : 'Karten'} auf Anhieb gewusst
          </p>
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Durchblättern zählt nicht für deinen Lernfortschritt.</p>
        </div>
        <div className="mt-auto flex flex-col gap-3">
          {state.again.length > 0 && (
            <Button onClick={() => setState(startBrowse(shuffle(state.again)))}>
              {state.again.length === 1 ? 'Die 1 schwierige Karte wiederholen' : `Die ${state.again.length} schwierigen Karten wiederholen`}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setState(startBrowse(shuffle([...cardsById.keys()])))}>
            Alle nochmal
          </Button>
          <Button variant={state.again.length ? 'ghost' : 'primary'} onClick={leave}>
            Fertig
          </Button>
        </div>
      </div>
    );
  } else if (!card) {
    body = null; // gelöschte Karte – wird unten übersprungen
  } else {
    body = (
      <div className="flex flex-1 flex-col gap-4">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? 'Vorderseite zeigen' : 'Karte umdrehen'}
          className="relative min-h-80 flex-1 perspective-[1200px]"
        >
          <div className={`relative h-full min-h-80 transition-transform duration-500 transform-3d ${flipped ? 'rotate-y-180' : ''}`}>
            <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 backface-hidden dark:bg-slate-900 dark:ring-slate-800">
              <Front card={card} lang={cardLang} />
              <p className="absolute bottom-4 text-sm text-slate-500 dark:text-slate-400">Tippen zum Umdrehen</p>
            </div>
            <div className="absolute inset-0 flex rotate-y-180 flex-col items-center justify-center overflow-y-auto rounded-3xl bg-primary-50 p-6 text-center shadow-sm ring-1 ring-primary-100 backface-hidden dark:bg-slate-800 dark:ring-slate-700">
              <Back card={card} lang={cardLang} />
            </div>
          </div>
        </button>
        {flipped ? (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => answer(false)}>
              Nochmal
            </Button>
            <Button onClick={() => answer(true)}>Gewusst</Button>
          </div>
        ) : (
          <Button block onClick={() => setFlipped(true)}>
            Umdrehen
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-10 bg-slate-50/90 backdrop-blur dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={leave}
            aria-label="Durchblättern beenden"
            className="-ml-2 grid size-12 place-items-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <Icon name="x" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{summary?.deck.name ?? ''}</p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="h-full rounded-full bg-primary-600 transition-[width] duration-300 dark:bg-primary-600" style={{ width: `${(done ? 1 : progress) * 100}%` }} />
            </div>
          </div>
          <span className="min-w-12 text-right text-sm text-slate-500 tabular-nums dark:text-slate-400">
            {state && !done && state.queue.length > 0 ? `${state.index + 1}/${state.queue.length}` : ''}
          </span>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <h1 className="sr-only">Durchblättern</h1>
        {body}</main>
    </div>
  );
}
