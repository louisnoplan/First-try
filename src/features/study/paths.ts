import type { StudyScope } from '@/data/study';
import { languagePath } from '@/domain/languages';
import type { Mode } from '@/domain/types';

export function studyPath(scope: StudyScope): string {
  if (scope.kind === 'deck') return `/lernen?stapel=${scope.deckId}`;
  if (scope.kind === 'topic') return `/lernen?thema=${scope.cardId}`;
  const lang = scope.language && scope.mode !== 'terms' ? `&sprache=${encodeURIComponent(scope.language)}` : '';
  return `/lernen?modus=${scope.mode}${lang}`;
}

export const browsePath = (deckId: string): string => `/durchblaettern?stapel=${deckId}`;

/** Seite mit den Stapeln eines Modus */
export function deckListPath(mode: Mode, language?: string): string {
  if (mode === 'terms') return '/begriffe';
  if (!language) return '/sprachen';
  return `${languagePath(language)}/${mode === 'vocab' ? 'vokabeln' : 'grammatik'}`;
}
