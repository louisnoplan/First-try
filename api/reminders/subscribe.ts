import { jsonEndpoint } from '../_lib/handler.js';
import { reminderApiFromEnv, reminderDeps } from '../_lib/reminderEnv.js';
import { reminderSubscribeSchema } from '../_lib/schemas.js';

/** POST /api/reminders/subscribe – Gerät für tägliche Erinnerungen anmelden (oder Zeit ändern). */
export const POST = jsonEndpoint(reminderSubscribeSchema, (r) => reminderApiFromEnv().subscribe(r), reminderDeps);
