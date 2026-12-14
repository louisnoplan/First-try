import { graderFromEnv } from '../_lib/claude.js';
import { envDeps, jsonEndpoint } from '../_lib/handler.js';
import { limiterFromEnv } from '../_lib/rateLimit.js';
import { termGradeRequestSchema } from '../_lib/schemas.js';

/** POST /api/grade/term – Begriffserklärung mit Score 0–10 und Feedback bewerten. */
export const POST = jsonEndpoint(termGradeRequestSchema, (r) => graderFromEnv().gradeTerm(r), envDeps(() => limiterFromEnv()));
