import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ACCESS_CODE_HEADER, OWNER_ONLY_MESSAGE, checkAccessCode } from './auth.js';
import { createGuestCode } from './guestCode.js';

// Keine echten KI-Aufrufe: Bewertung und Assistent liefern feste Antworten.
const grader = { gradeVocab: vi.fn(async () => ({ ok: 'grade' })), gradeTerm: vi.fn(async () => ({ ok: 'grade' })), gradeGrammar: vi.fn() };
const assistant = { suggest: vi.fn(async () => ({ ok: 'suggest' })), cardsFromSource: vi.fn(async () => ({ ok: 'cards' })) };
vi.mock('./claude.js', () => ({ graderFromEnv: () => grader }));
vi.mock('./assistant.js', () => ({ assistantFromEnv: () => assistant }));

const { POST: cards } = await import('../assistant/cards.js');
const { POST: suggest } = await import('../assistant/suggest.js');
const { POST: grade } = await import('../grade/[kind].js');
const { GET: ping } = await import('../ping.js');

const MAIN = 'haupt-code-fuer-tests';
const env = { APP_ACCESS_CODE: MAIN, ANTHROPIC_API_KEY: 'dummy', RATE_LIMIT_PER_MINUTE: '1000' };
const saved: Record<string, string | undefined> = {};
beforeAll(() => {
  for (const [k, v] of Object.entries(env)) {
    saved[k] = process.env[k];
    process.env[k] = v;
  }
});
afterAll(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const post = (path: string, code: string, body: unknown) =>
  new Request(`https://x${path}`, { method: 'POST', headers: { [ACCESS_CODE_HEADER]: code }, body: JSON.stringify(body) });

const suggestBody = { mode: 'term', term: 'Liquidität' };
const cardsBody = { mode: 'term', maxCards: 5, text: 'Folie 1: Liquidität' };
const gradeBody = { term: 'Liquidität', reference: 'Zahlungsfähigkeit', answer: 'Man kann zahlen.' };

describe('Zugang: Hauptcode und Gast-Code', () => {
  it('checkAccessCode meldet die Rolle', async () => {
    const { code } = await createGuestCode(MAIN);
    const req = (c: string) => new Request('https://x/api/ping', { headers: { [ACCESS_CODE_HEADER]: c } });
    expect(checkAccessCode(req(MAIN), MAIN)).toBe('owner');
    expect(checkAccessCode(req(code), MAIN)).toBe('guest');
  });

  it('Gast-Code: 403 am Assistenten, 200 bei Bewertung und Ping', async () => {
    const { code } = await createGuestCode(MAIN);
    assistant.suggest.mockClear();
    assistant.cardsFromSource.mockClear();

    for (const res of [await cards(post('/api/assistant/cards', code, cardsBody)), await suggest(post('/api/assistant/suggest', code, suggestBody))]) {
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'forbidden', message: OWNER_ONLY_MESSAGE });
    }
    expect(assistant.suggest).not.toHaveBeenCalled();
    expect(assistant.cardsFromSource).not.toHaveBeenCalled();

    expect((await grade(post('/api/grade/term', code, gradeBody))).status).toBe(200);
    expect(ping(new Request('https://x/api/ping', { headers: { [ACCESS_CODE_HEADER]: code } })).status).toBe(200);
  });

  it('Hauptcode funktioniert überall', async () => {
    expect(await (await cards(post('/api/assistant/cards', MAIN, cardsBody))).json()).toEqual({ ok: 'cards' });
    expect(await (await suggest(post('/api/assistant/suggest', MAIN, suggestBody))).json()).toEqual({ ok: 'suggest' });
    expect((await grade(post('/api/grade/term', MAIN, gradeBody))).status).toBe(200);
    expect(ping(new Request('https://x/api/ping', { headers: { [ACCESS_CODE_HEADER]: MAIN } })).status).toBe(200);
  });

  it('falscher Code bleibt 401 – auch am Assistenten', async () => {
    expect((await suggest(post('/api/assistant/suggest', 'falsch', suggestBody))).status).toBe(401);
  });
});
