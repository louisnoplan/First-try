import type { McVariant } from '@/domain/questions/mc';
import type { LanguageInfo } from '@/domain/languages';
import type { Direction } from '@/domain/types';

/** „en“ in Varianten und Richtungen steht für die Fremdsprache des Stapels. */
export function mcPromptLabel(variant: McVariant, lang: LanguageInfo): string {
  switch (variant) {
    case 'de→en-word':
      return `Wie heißt das auf ${lang.name}?`;
    case 'de→en-paraphrase':
      return `Welche Umschreibung (${lang.name}) passt?`;
    case 'en→de-word':
      return 'Was heißt das auf Deutsch?';
    case 'en→para':
      return 'Welche Umschreibung passt?';
    case 'de→en-both':
      return `Wort und Umschreibung (${lang.name})`;
    case 'term→expl':
      return 'Welche Erklärung passt?';
    case 'grammar-use':
      return 'Wofür benutzt man das?';
    case 'grammar-name-for-use':
      return 'Welche Regel passt dazu?';
    case 'grammar-example':
      return 'Welche Regel steckt in diesem Satz?';
    case 'grammar-gap':
      return 'Was gehört in die Lücke?';
    case 'grammar-fix':
      return 'Welcher Satz ist richtig?';
    case 'grammar-choice':
      return 'A oder B – und warum?';
    case 'grammar-find-error':
      return 'Welcher Satz ist falsch?';
    case 'grammar-pair':
      return 'Was gehört dazu?';
  }
}

export function writePromptLabel(direction: Direction, lang: LanguageInfo): string {
  switch (direction) {
    case 'de→en':
      return `Schreib es auf ${lang.name}`;
    case 'en→de':
      return 'Schreib die deutsche Übersetzung';
    case 'en→para':
      return `Beschreibe das Wort auf ${lang.name}`;
    case 'term→expl':
      return 'Erkläre den Begriff';
    case 'grammar':
      return 'Grammatik';
  }
}

export function directionBadge(direction: Direction, lang: LanguageInfo): string {
  switch (direction) {
    case 'de→en':
      return `DE → ${lang.short}`;
    case 'en→de':
      return `${lang.short} → DE`;
    case 'en→para':
      return 'Umschreibung';
    case 'term→expl':
      return 'Begriff';
    case 'grammar':
      return 'Grammatik';
  }
}

/** lang-Attribut für Fragen/Antworten: „en“ = Fremdsprache */
export const langAttr = (side: 'en' | 'de' | undefined, lang: LanguageInfo): string | undefined =>
  side === 'de' ? 'de' : side === 'en' ? lang.code : undefined;
