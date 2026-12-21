import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCESS_CODE_HEADER } from './auth.js';
import { createGuestCode } from './guestCode.js';
import { fileLibrary } from './grammarLibrary.js';
import { GET } from '../grammar/[name].js';

const MAIN = 'haupt-code-bibliothek';
let saved: string | undefined;
let savedKey: string | undefined;
beforeAll(() => {
  saved = process.env.APP_ACCESS_CODE;
  savedKey = process.env.ANTHROPIC_API_KEY;
  process.env.APP_ACCESS_CODE = MAIN;
  delete process.env.ANTHROPIC_API_KEY; // Bibliothek braucht keine KI
});
afterAll(() => {
  if (saved === undefined) delete process.env.APP_ACCESS_CODE;
  else process.env.APP_ACCESS_CODE = saved;
  if (savedKey !== undefined) process.env.ANTHROPIC_API_KEY = savedKey;
});

const get = (path: string, code?: string) =>
  GET(new Request(`https://x${path}`, { headers: code === undefined ? {} : { [ACCESS_CODE_HEADER]: code } }));

describe('GET /api/grammar/*', () => {
  it('Hauptcode: Katalog mit Themenzahl und Version, Kapitel vollständig', async () => {
    const res = await get('/api/grammar/catalog', MAIN);
    expect(res.status).toBe(200);
    const { chapters } = (await res.json()) as { chapters: { id: string; topicCount: number; version: number; section: string }[] };
    expect(chapters.map((c) => c.id)).toEqual(['present-tenses', 'commas']);
    expect(chapters.every((c) => c.topicCount > 0 && c.version >= 1 && c.section === 'course')).toBe(true);

    const ch = await get('/api/grammar/chapter?id=commas', MAIN);
    expect(ch.status).toBe(200);
    const body = (await ch.json()) as { id: string; topics: unknown[] };
    expect(body.id).toBe('commas');
    expect(body.topics.length).toBe(chapters[1]!.topicCount);
  });

  it('Gast-Code darf laden', async () => {
    const { code } = await createGuestCode(MAIN);
    expect((await get('/api/grammar/catalog', code)).status).toBe(200);
    expect((await get('/api/grammar/chapter?id=present-tenses', code)).status).toBe(200);
  });

  it('abgelaufener Gast-Code, falscher Code und kein Code bekommen 401', async () => {
    const { code: expired } = await createGuestCode(MAIN, new Date('2020-01-01T00:00:00Z'));
    for (const code of [expired, 'falsch', undefined]) {
      for (const path of ['/api/grammar/catalog', '/api/grammar/chapter?id=commas']) {
        const res = await get(path, code);
        expect(res.status, `${path} mit ${code}`).toBe(401);
        expect(JSON.stringify(await res.json())).not.toContain('topics');
      }
    }
  });

  it('unbekanntes Kapitel und Pfad-Tricks ⇒ 404', async () => {
    for (const id of ['gibt-es-nicht', '../catalog', 'catalog', '..%2F..%2Fpackage', '']) {
      expect((await get(`/api/grammar/chapter?id=${id}`, MAIN)).status, id).toBe(404);
    }
    expect((await get('/api/grammar/unbekannt', MAIN)).status).toBe(404);
  });

  it('Vercel liefert den Pfadparameter als Query (name=chapter)', async () => {
    expect((await get('/api/grammar/x?name=chapter&id=commas', MAIN)).status).toBe(200);
  });

  it('fehlende Inhalte ⇒ verständlicher Fehler statt Absturz', () => {
    expect(() => fileLibrary('/gibt/es/nicht').catalog()).toThrow(/fehlen/);
  });
});
