import { jsonEndpoint } from '../_lib/handler.js';
import { reminderApiFromEnv, reminderDeps } from '../_lib/reminderEnv.js';
import { reminderEndpointSchema } from '../_lib/schemas.js';

/** POST /api/reminders/test – sofort eine Testnachricht an dieses Gerät schicken. */
export const POST = jsonEndpoint(reminderEndpointSchema, (r) => reminderApiFromEnv().test(r), reminderDeps);
