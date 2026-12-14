import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { ApiError } from './http.js';
import { TERM_SYSTEM, VOCAB_SYSTEM, termUserMessage, vocabUserMessage } from './prompts.js';
import type { TermGradeRequest, TermGradeResponse, VocabGradeRequest, VocabGradeResponse } from './schemas.js';

/** Günstiges, schnelles Modell; per Umgebungsvariable umstellbar. */
export const DEFAULT_MODEL = 'claude-haiku-5-5';

export interface Grader {
  gradeVocab(r: VocabGradeRequest): Promise<VocabGradeResponse>;
  gradeTerm(r: TermGradeRequest): Promise<TermGradeResponse>;
}

const vocabOutput = z.object({
  translationCorrect: z.boolean(),
  meaningCorrect: z.boolean(),
  correction: z.string().nullable(),
  paraphraseScore: z.number().nullable(),
  feedback: z.string(),
});

const termOutput = z.object({
  score: z.number(),
  feedback: z.string(),
  missing: z.array(z.string()),
  wrong: z.array(z.string()),
});

const clampScore = (n: number) => Math.round(Math.min(10, Math.max(0, n)) * 10) / 10;

export function claudeGrader(client: Anthropic, model: string): Grader {
  async function ask<S extends z.ZodType>(system: string, content: string, schema: S): Promise<z.infer<S>> {
    let res;
    try {
      res = await client.messages.parse({
        model,
        max_tokens: 2048,
        system,
        output_config: { effort: 'low', format: zodOutputFormat(schema) },
        messages: [{ role: 'user', content }],
      });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) throw new ApiError('rate_limited', 'Die KI ist gerade ausgelastet – bitte gleich nochmal.');
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
        console.error('Claude API: Schlüssel ungültig', e.status);
        throw new ApiError('not_configured', 'Der API-Schlüssel auf dem Server ist ungültig.');
      }
      if (e instanceof Anthropic.APIError) {
        console.error('Claude API-Fehler', e.status, e.message);
        throw new ApiError('upstream', 'Die KI ist gerade nicht erreichbar.');
      }
      throw e;
    }
    if (res.stop_reason === 'refusal') throw new ApiError('refused', 'Die KI hat die Bewertung abgelehnt.');
    if (!res.parsed_output) {
      console.error('Claude API: keine gültige Ausgabe', res.stop_reason);
      throw new ApiError('upstream', 'Die KI hat keine gültige Bewertung geliefert.');
    }
    return res.parsed_output as z.infer<S>;
  }

  return {
    async gradeVocab(r) {
      const out = await ask(VOCAB_SYSTEM, vocabUserMessage(r), vocabOutput);
      const checkTranslation = r.answer !== undefined;
      const checkParaphrase = r.paraphrase !== undefined && r.referenceParaphrase !== undefined;
      const correct = checkTranslation && out.translationCorrect && out.meaningCorrect;
      return {
        translation: checkTranslation
          ? {
              correct,
              meaningCorrect: out.meaningCorrect,
              correction: !correct && out.meaningCorrect && out.correction?.trim() ? out.correction.trim() : null,
            }
          : null,
        paraphraseScore: checkParaphrase ? clampScore(out.paraphraseScore ?? 0) : null,
        feedback: out.feedback.trim(),
      };
    },
    async gradeTerm(r) {
      const out = await ask(TERM_SYSTEM, termUserMessage(r), termOutput);
      return {
        score: clampScore(out.score),
        feedback: out.feedback.trim(),
        missing: out.missing.map((s) => s.trim()).filter(Boolean).slice(0, 4),
        wrong: out.wrong.map((s) => s.trim()).filter(Boolean).slice(0, 4),
      };
    },
  };
}

let shared: Grader | undefined;

export function graderFromEnv(env = process.env): Grader {
  if (!env.ANTHROPIC_API_KEY) throw new ApiError('not_configured', 'Der Server ist noch nicht eingerichtet (ANTHROPIC_API_KEY fehlt).');
  shared ??= claudeGrader(new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25_000 }), env.CLAUDE_MODEL || DEFAULT_MODEL);
  return shared;
}
