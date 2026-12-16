import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { ApiError } from './http.js';
import { base32, guestMessage, parseGuestCode } from './guestCode.js';

export const ACCESS_CODE_HEADER = 'x-app-code';

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/**
 * Prüft den Zugangscode (zeitkonstanter Vergleich). Wirft ApiError.
 * Erlaubt sind der Hauptcode (APP_ACCESS_CODE) und daraus erzeugte Gast-Codes bis zu ihrem Ablaufdatum.
 */
export function checkAccessCode(request: Request, expected: string | undefined, now = new Date()): void {
  if (!expected) throw new ApiError('not_configured', 'Der Server ist noch nicht eingerichtet (APP_ACCESS_CODE fehlt).');
  const given = request.headers.get(ACCESS_CODE_HEADER) ?? '';
  if (!given) throw new ApiError('unauthorized', 'Der Zugangscode stimmt nicht.');
  if (same(given, expected)) return;

  const guest = parseGuestCode(given);
  if (guest) {
    const sig = base32(createHmac('sha256', expected).update(guestMessage(guest.date), 'utf8').digest());
    if (same(guest.signature, sig)) {
      if (now.getTime() >= guest.expiresAt.getTime()) {
        throw new ApiError('unauthorized', 'Der Gast-Code ist abgelaufen. Bitte frag nach einem neuen.');
      }
      return;
    }
  }
  throw new ApiError('unauthorized', 'Der Zugangscode stimmt nicht.');
}
