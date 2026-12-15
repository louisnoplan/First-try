import { describe, expect, it } from 'vitest';
import { vocabUserMessage } from './prompts.js';
import { vocabGradeRequestSchema } from './schemas.js';

describe('Wort → Umschreibung (en→para)', () => {
  const base = { direction: 'en→para' as const, prompt: ['gist'], accepted: ['gist'], referenceParaphrase: 'the main point', paraphrase: 'the most important idea' };

  it('akzeptiert nur Anfragen mit Umschreibung und ohne Übersetzung', () => {
    expect(vocabGradeRequestSchema.safeParse(base).success).toBe(true);
    expect(vocabGradeRequestSchema.safeParse({ ...base, answer: 'Kern' }).success).toBe(false);
    expect(vocabGradeRequestSchema.safeParse({ ...base, paraphrase: undefined }).success).toBe(false);
  });

  it('fragt nur die Umschreibung ab, Deutsch nur wenn vorhanden', () => {
    const msg = vocabUserMessage(base);
    expect(msg).toContain('Shown word (English): gist');
    expect(msg).toContain('Do not check a translation');
    expect(msg).toContain('<paraphrase>the most important idea</paraphrase>');
    expect(msg).not.toContain('German translation');
    expect(vocabUserMessage({ ...base, accepted: ['Kern', 'Wesentliches'], language: 'French' })).toContain('German translation: Kern, Wesentliches');
  });
});
