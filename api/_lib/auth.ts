import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiError } from './http.js';

export const ACCESS_CODE_HEADER = 'x-app-code';

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();

/** Prüft den Zugangscode (zeitkonstanter Vergleich). Wirft ApiError. */
export function checkAccessCode(request: Request, expected: string | undefined): void {
  if (!expected) throw new ApiError('not_configured', 'Der Server ist noch nicht eingerichtet (APP_ACCESS_CODE fehlt).');
  const given = request.headers.get(ACCESS_CODE_HEADER) ?? '';
  if (!given || !timingSafeEqual(digest(given), digest(expected))) {
    throw new ApiError('unauthorized', 'Der Zugangscode stimmt nicht.');
  }
}
