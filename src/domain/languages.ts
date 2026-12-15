/**
 * Sprachen für Vokabeln und Grammatik. Gespeichert wird nur der Name
 * (z. B. „Französisch“); Kürzel und englischer Name werden daraus abgeleitet.
 */

export const DEFAULT_LANGUAGE = 'Englisch';

export interface LanguageInfo {
  /** Anzeigename, z. B. „Französisch“ */
  name: string;
  /** BCP-47-Code fürs lang-Attribut (Aussprache, Rechtschreibprüfung), falls bekannt */
  code?: string;
  /** Kurzform für Abzeichen, z. B. „FR“ */
  short: string;
  /** Englischer Name für die KI, z. B. „French“ */
  english: string;
}

const KNOWN: Record<string, { code: string; english: string }> = {
  englisch: { code: 'en', english: 'English' },
  französisch: { code: 'fr', english: 'French' },
  franzoesisch: { code: 'fr', english: 'French' },
  spanisch: { code: 'es', english: 'Spanish' },
  italienisch: { code: 'it', english: 'Italian' },
  portugiesisch: { code: 'pt', english: 'Portuguese' },
  niederländisch: { code: 'nl', english: 'Dutch' },
  schwedisch: { code: 'sv', english: 'Swedish' },
  norwegisch: { code: 'no', english: 'Norwegian' },
  dänisch: { code: 'da', english: 'Danish' },
  polnisch: { code: 'pl', english: 'Polish' },
  tschechisch: { code: 'cs', english: 'Czech' },
  russisch: { code: 'ru', english: 'Russian' },
  türkisch: { code: 'tr', english: 'Turkish' },
  griechisch: { code: 'el', english: 'Greek' },
  latein: { code: 'la', english: 'Latin' },
  chinesisch: { code: 'zh', english: 'Chinese' },
  japanisch: { code: 'ja', english: 'Japanese' },
  koreanisch: { code: 'ko', english: 'Korean' },
  arabisch: { code: 'ar', english: 'Arabic' },
};

/** Vorschläge beim Anlegen einer Sprache */
export const LANGUAGE_SUGGESTIONS = ['Englisch', 'Französisch', 'Spanisch', 'Italienisch', 'Portugiesisch', 'Niederländisch', 'Latein'];

export const normalizeLanguageName = (name: string): string => name.trim().replace(/\s+/g, ' ');

export function languageInfo(name: string | undefined): LanguageInfo {
  const n = normalizeLanguageName(name || DEFAULT_LANGUAGE);
  const known = KNOWN[n.toLocaleLowerCase('de-DE')];
  return {
    name: n,
    code: known?.code,
    short: (known?.code ?? n.slice(0, 2)).toUpperCase(),
    english: known?.english ?? n,
  };
}

export const deckLanguage = (deck: { language?: string }): string => normalizeLanguageName(deck.language || DEFAULT_LANGUAGE);

export const sameLanguage = (a: string, b: string): boolean =>
  normalizeLanguageName(a).toLocaleLowerCase('de-DE') === normalizeLanguageName(b).toLocaleLowerCase('de-DE');

/** Pfad-Teil für eine Sprache */
export const languagePath = (name: string): string => `/sprachen/${encodeURIComponent(normalizeLanguageName(name))}`;
