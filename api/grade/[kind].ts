import { graderFromEnv } from '../_lib/claude.js';
import { envDeps, jsonEndpoint } from '../_lib/handler.js';
import { limiterFromEnv } from '../_lib/rateLimit.js';
import { dispatch } from '../_lib/router.js';
import { grammarGradeRequestSchema, termGradeRequestSchema, vocabGradeRequestSchema } from '../_lib/schemas.js';

const deps = envDeps(() => limiterFromEnv());

/**
 * KI-Bewertungen in einer Function:
 * - POST /api/grade/vocab   – Synonym/Schreibweise und Paraphrase einer Vokabel
 * - POST /api/grade/term    – Begriffserklärung (Score 0–10 und Feedback)
 * - POST /api/grade/grammar – Übersetzung mit der geübten Grammatikregel
 */
const handle = dispatch('kind', {
  vocab: { POST: jsonEndpoint(vocabGradeRequestSchema, (r) => graderFromEnv().gradeVocab(r), deps) },
  term: { POST: jsonEndpoint(termGradeRequestSchema, (r) => graderFromEnv().gradeTerm(r), deps) },
  grammar: { POST: jsonEndpoint(grammarGradeRequestSchema, (r) => graderFromEnv().gradeGrammar(r), deps) },
});

export const GET = handle;
export const POST = handle;
