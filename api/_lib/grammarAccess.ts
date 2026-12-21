import { checkAccessCode, type AccessRole } from './auth.js';
import { ApiError } from './http.js';

/** Meldung für Gäste (eigene, nicht die des Assistenten) */
export const GRAMMAR_OWNER_ONLY_MESSAGE = 'Die Grammatik-Bibliothek ist nur mit dem Hauptcode verfügbar.';

/**
 * Wer darf die Grammatik-Bibliothek laden? Die einzige Stelle für diese Regel.
 *
 * - Hauptcode: immer.
 * - Gast-Code: nur, wenn GRAMMAR_GUEST_ACCESS=true gesetzt ist (Standard: aus) – sonst 403.
 * - Kein, falscher oder abgelaufener Code: 401 (aus checkAccessCode).
 *
 * Kommt später z. B. ein Bezahlmodell dazu, gehört die Prüfung hierher (eine weitere Bedingung
 * je Rolle) – die Endpunkte rufen nur diese Funktion auf.
 */
export function checkLibraryAccess(request: Request, env: Record<string, string | undefined> = process.env, now = new Date()): AccessRole {
  const role = checkAccessCode(request, env.APP_ACCESS_CODE, now);
  if (role === 'owner') return role;
  if (guestAccessEnabled(env)) return role;
  throw new ApiError('forbidden', GRAMMAR_OWNER_ONLY_MESSAGE);
}

/** Schalter GRAMMAR_GUEST_ACCESS: nur der Wert „true“ (Groß/Klein egal) schaltet ein */
export const guestAccessEnabled = (env: Record<string, string | undefined>): boolean => env.GRAMMAR_GUEST_ACCESS?.trim().toLowerCase() === 'true';
