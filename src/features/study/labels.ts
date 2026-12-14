import type { McVariant } from '@/domain/questions/mc';
import type { Direction } from '@/domain/types';

export const MC_PROMPT_LABEL: Record<McVariant, string> = {
  'de→en-word': 'Wie heißt das auf Englisch?',
  'de→en-paraphrase': 'Welche englische Umschreibung passt?',
  'en→de-word': 'Was heißt das auf Deutsch?',
  'term→expl': 'Welche Erklärung passt?',
};

export const WRITE_PROMPT_LABEL: Record<Direction, string> = {
  'de→en': 'Schreib das englische Wort',
  'en→de': 'Schreib die deutsche Übersetzung',
  'term→expl': 'Erkläre den Begriff',
};

export const DIRECTION_BADGE: Record<Direction, string> = {
  'de→en': 'DE → EN',
  'en→de': 'EN → DE',
  'term→expl': 'Begriff',
};
