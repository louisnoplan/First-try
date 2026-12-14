import { describe, expect, it } from 'vitest';
import { browseAnswer, browseCurrent, browseFinished, browseTotal, startBrowse } from './browse';

describe('Durchblättern', () => {
  it('„Nochmal“ hängt die Karte ans Ende, bis sie gewusst wird', () => {
    let s = startBrowse(['a', 'b']);
    s = browseAnswer(s, false); // a nochmal
    expect(browseCurrent(s)).toBe('b');
    s = browseAnswer(s, true);
    expect(browseCurrent(s)).toBe('a');
    s = browseAnswer(s, false); // a erneut nicht gewusst
    s = browseAnswer(s, true);
    expect(browseFinished(s)).toBe(true);
    expect(s.again).toEqual(['a']);
    expect(browseTotal(s)).toBe(2);
  });
  it('am Ende ändert eine Antwort nichts', () => {
    const s = startBrowse([]);
    expect(browseAnswer(s, true)).toBe(s);
    expect(browseFinished(s)).toBe(true);
  });
});
