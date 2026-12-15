import { graderFromEnv } from '../_lib/claude.js';
import { envDeps, jsonEndpoint } from '../_lib/handler.js';
import { limiterFromEnv } from '../_lib/rateLimit.js';
import { grammarGradeRequestSchema } from '../_lib/schemas.js';

/** POST /api/grade/grammar – Übersetzung mit der geübten Grammatikregel bewerten (Score 0–10). */
export const POST = jsonEndpoint(grammarGradeRequestSchema, (r) => graderFromEnv().gradeGrammar(r), envDeps(() => limiterFromEnv()));
