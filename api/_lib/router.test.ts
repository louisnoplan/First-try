import { describe, expect, it } from 'vitest';
import { dispatch, routeName } from './router';
import * as grade from '../grade/[kind]';
import * as reminders from '../reminders/[action]';

describe('dispatch', () => {
  const h = dispatch('kind', { a: { POST: () => new Response('A') }, b: { GET: () => new Response('B') } });

  it('liest den Namen aus Query-Parameter oder Pfad', () => {
    expect(routeName(new Request('http://x/api/grade/vocab'), 'kind')).toBe('vocab');
    expect(routeName(new Request('http://x/api/grade/[kind]?kind=term'), 'kind')).toBe('term');
  });

  it('leitet weiter und meldet unbekannte Endpunkte und falsche Methoden', async () => {
    expect(await (await h(new Request('http://x/api/grade/a', { method: 'POST' }))).text()).toBe('A');
    expect((await h(new Request('http://x/api/grade/b'))).status).toBe(200);
    expect((await h(new Request('http://x/api/grade/c', { method: 'POST' }))).status).toBe(404);
    expect((await h(new Request('http://x/api/grade/toString', { method: 'POST' }))).status).toBe(404);
    const wrong = await h(new Request('http://x/api/grade/a'));
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get('allow')).toBe('POST');
  });
});

describe('zusammengelegte Functions', () => {
  it('kennen alle bisherigen Adressen', async () => {
    for (const kind of ['vocab', 'term', 'grammar']) {
      // ohne Zugangscode → 401, d. h. der Endpunkt existiert
      const r = await grade.POST(new Request(`http://x/api/grade/${kind}`, { method: 'POST', body: '{}' }));
      expect([401, 500]).toContain(r.status);
    }
    expect((await grade.POST(new Request('http://x/api/grade/nix', { method: 'POST' }))).status).toBe(404);
    for (const action of ['subscribe', 'update', 'unsubscribe', 'test']) {
      const r = await reminders.POST(new Request(`http://x/api/reminders/${action}`, { method: 'POST', body: '{}' }));
      expect(r.status).not.toBe(404);
      expect(r.status).not.toBe(405);
    }
    expect((await reminders.GET(new Request('http://x/api/reminders/subscribe'))).status).toBe(405);
    expect((await reminders.GET(new Request('http://x/api/reminders/cron'))).status).not.toBe(404);
    expect((await reminders.GET(new Request('http://x/api/reminders/key'))).status).not.toBe(404);
  });
});
