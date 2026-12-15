import { jsonEndpoint } from '../_lib/handler.js';
import { reminderApiFromEnv, reminderDeps } from '../_lib/reminderEnv.js';
import { reminderUpdateSchema } from '../_lib/schemas.js';

/** POST /api/reminders/update – Lernstand (gelernt am, Serie, fällig) oder Uhrzeit melden. */
export const POST = jsonEndpoint(reminderUpdateSchema, (r) => reminderApiFromEnv().update(r), reminderDeps);
