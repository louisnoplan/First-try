/**
 * Gast-Codes: zweiter Zugangscode, der nur eine begrenzte Zeit gilt (Standard 30 Tage).
 *
 * Aufbau: G-JJJJMMTT-XXXXXXXXXXXX – gültig bis einschließlich JJJJ-MM-TT (UTC).
 * XXXX = HMAC-SHA256(Hauptcode, "explain-it-guest:JJJJMMTT"), base32, 12 Zeichen (60 Bit).
 * Erzeugt wird der Code in der App aus dem gespeicherten Hauptcode; der Server prüft ihn
 * mit APP_ACCESS_CODE. Ohne Hauptcode lässt sich kein Gast-Code fälschen oder verlängern.
 * Alle Gast-Codes werden ungültig, sobald der Hauptcode geändert wird.
 *
 * Keine Node-Importe: Die Datei wird auch im Browser verwendet.
 */

export const GUEST_DAYS = 30;
const SIG_LENGTH = 12;
const PATTERN = /^G-(\d{4})(\d{2})(\d{2})-([A-Z2-7]{12})$/;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const guestMessage = (yyyymmdd: string) => `explain-it-guest:${yyyymmdd}`;

/** Base32 (RFC 4648, ohne Auffüllen), auf `length` Zeichen gekürzt */
export function base32(bytes: Uint8Array, length = SIG_LENGTH): string {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5 && out.length < length) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= 0xff;
    if (out.length >= length) break;
  }
  return out;
}

/** Eingabe vereinheitlichen: Leerraum weg, Großbuchstaben */
export const normalizeGuestCode = (code: string) => code.trim().replace(/\s+/g, '').toUpperCase();

export const isGuestCode = (code: string | undefined): boolean => !!code && PATTERN.test(normalizeGuestCode(code));

export interface ParsedGuestCode {
  /** JJJJMMTT */
  date: string;
  signature: string;
  /** Erster Zeitpunkt, an dem der Code nicht mehr gilt (Tag nach dem Datum, 0 Uhr UTC) */
  expiresAt: Date;
}

export function parseGuestCode(code: string): ParsedGuestCode | null {
  const m = PATTERN.exec(normalizeGuestCode(code));
  if (!m) return null;
  const [, y, mo, d, signature] = m;
  const day = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  // Ungültige Daten wie 20271340 abweisen
  if (day.getUTCFullYear() !== Number(y) || day.getUTCMonth() !== Number(mo) - 1 || day.getUTCDate() !== Number(d)) return null;
  return { date: `${y}${mo}${d}`, signature: signature!, expiresAt: new Date(day.getTime() + 86_400_000) };
}

const yyyymmdd = (d: Date) =>
  `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;

/** Letzter gültiger Tag (für die Anzeige) */
export const lastValidDay = (p: ParsedGuestCode) => new Date(p.expiresAt.getTime() - 86_400_000);

/** Erzeugt einen Gast-Code (WebCrypto – im Browser und in Node verfügbar). */
export async function createGuestCode(accessCode: string, now = new Date(), days = GUEST_DAYS): Promise<{ code: string; validUntil: Date }> {
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
  const date = yyyymmdd(last);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(accessCode), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(guestMessage(date))));
  return { code: `G-${date}-${base32(sig)}`, validUntil: last };
}
