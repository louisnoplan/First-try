import { jsonEndpoint } from '../_lib/handler.js';
import { reminderApiFromEnv, reminderDeps } from '../_lib/reminderEnv.js';
import { reminderEndpointSchema } from '../_lib/schemas.js';

/** POST /api/reminders/unsubscribe – Erinnerungen für dieses Gerät abschalten. */
export const POST = jsonEndpoint(reminderEndpointSchema, (r) => reminderApiFromEnv().unsubscribe(r), reminderDeps);
