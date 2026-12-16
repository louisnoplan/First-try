import { describe, expect, it } from 'vitest';
import { ACCESS_CODE_HEADER, checkAccessCode } from './auth.js';
import { createGuestCode, isGuestCode, lastValidDay, parseGuestCode } from './guestCode.js';

const req = (code: string) => new Request('https://x/api/ping', { headers: { [ACCESS_CODE_HEADER]: code } });
const MAIN = 'mein-geheimer-code';
const now = new Date('2026-12-16T10:00:00Z');

describe('Gast-Code (30 Tage)', () => {
  it('wird in der App erzeugt und gilt bis einschließlich Tag 30', async () => {
    const { code, validUntil } = await createGuestCode(MAIN, now);
    expect(code).toMatch(/^G-20270115-[A-Z2-7]{12}$/);
    expect(validUntil.toISOString().slice(0, 10)).toBe('2027-01-15');
    expect(isGuestCode(code)).toBe(true);
    expect(lastValidDay(parseGuestCode(code)!).toISOString().slice(0, 10)).toBe('2027-01-15');

    expect(() => checkAccessCode(req(code), MAIN, now)).not.toThrow();
    expect(() => checkAccessCode(req(` ${code.toLowerCase()} `), MAIN, now)).not.toThrow();
    expect(() => checkAccessCode(req(code), MAIN, new Date('2027-01-15T23:59:59Z'))).not.toThrow();
    expect(() => checkAccessCode(req(code), MAIN, new Date('2027-01-16T00:00:00Z'))).toThrow(/abgelaufen/);
  });

  it('lässt sich nicht fälschen oder verlängern', async () => {
    const { code } = await createGuestCode(MAIN, now);
    const later = code.replace('20270115', '20271231');
    expect(() => checkAccessCode(req(later), MAIN, now)).toThrow(/stimmt nicht/);
    const other = (await createGuestCode('anderer-code', now)).code;
    expect(() => checkAccessCode(req(other), MAIN, now)).toThrow(/stimmt nicht/);
    // nach Änderung des Hauptcodes ungültig
    expect(() => checkAccessCode(req(code), 'neuer-hauptcode', now)).toThrow(/stimmt nicht/);
    expect(parseGuestCode('G-20271340-AAAAAAAAAAAA')).toBeNull();
    expect(isGuestCode(MAIN)).toBe(false);
  });

  it('Hauptcode funktioniert weiter', () => {
    expect(() => checkAccessCode(req(MAIN), MAIN, now)).not.toThrow();
    expect(() => checkAccessCode(req(''), MAIN, now)).toThrow(/stimmt nicht/);
    expect(() => checkAccessCode(req('x'), undefined, now)).toThrow(/eingerichtet/);
  });
});
