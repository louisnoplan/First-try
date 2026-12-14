import type { StudyScope } from '@/data/study';

export function studyPath(scope: StudyScope): string {
  return scope.kind === 'deck' ? `/lernen?stapel=${scope.deckId}` : `/lernen?modus=${scope.mode}`;
}

export const browsePath = (deckId: string): string => `/durchblaettern?stapel=${deckId}`;
