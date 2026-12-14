import { graderFromEnv } from '../_lib/claude.js';
import { envDeps, jsonEndpoint } from '../_lib/handler.js';
import { limiterFromEnv } from '../_lib/rateLimit.js';
import { vocabGradeRequestSchema } from '../_lib/schemas.js';

/** POST /api/grade/vocab – Synonym/Schreibweise und Paraphrase einer Vokabel bewerten. */
export const POST = jsonEndpoint(vocabGradeRequestSchema, (r) => graderFromEnv().gradeVocab(r), envDeps(() => limiterFromEnv()));
