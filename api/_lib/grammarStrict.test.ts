import { describe, expect, it } from 'vitest';
import { grammarUserMessage } from './prompts.js';
import { grammarGradeRequestSchema } from './schemas.js';

describe('Grammatik: strenge Themen', () => {
  const base = { topic: 'Commas', use: 'u', form: 'f', prompt: 'Wir unterschreiben, wenn sie zustimmen.', reference: ['We will sign if they agree.'], answer: 'We will sign, if they agree.' };

  it('nimmt strict an und erwähnt Zeichensetzung nur dann', () => {
    expect(grammarGradeRequestSchema.safeParse({ ...base, strict: true }).success).toBe(true);
    expect(grammarUserMessage({ ...base, strict: true })).toContain('punctuation, capitalization');
    expect(grammarUserMessage(base)).not.toContain('punctuation');
  });
});
