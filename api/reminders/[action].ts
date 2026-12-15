import { checkAccessCode } from '../_lib/auth.js';
import { jsonEndpoint } from '../_lib/handler.js';
import { ApiError, errorResponse, json } from '../_lib/http.js';
import { checkCronSecret, redisFromEnv, storeFromEnv, vapidFromEnv, webPushSender } from '../_lib/pushServer.js';
import { reminderApiFromEnv, reminderDeps } from '../_lib/reminderEnv.js';
import { runReminders } from '../_lib/reminders.js';
import { dispatch } from '../_lib/router.js';
import { reminderEndpointSchema, reminderSubscribeSchema, reminderUpdateSchema } from '../_lib/schemas.js';

/** GET /api/reminders/key – öffentlicher VAPID-Schlüssel (prüft auch, ob alles eingerichtet ist). */
function key(request: Request): Response {
  try {
    checkAccessCode(request, process.env.APP_ACCESS_CODE);
    const { publicKey } = vapidFromEnv();
    if (!redisFromEnv()) throw new ApiError('not_configured', 'Für Erinnerungen braucht der Server Upstash Redis (siehe Anleitung).');
    return json({ publicKey });
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e);
    throw e;
  }
}

/**
 * GET/POST /api/reminders/cron – vom Zeitdienst (z. B. cron-job.org, alle 15 Minuten) aufgerufen.
 * Braucht „Authorization: Bearer <CRON_SECRET>“.
 */
async function cron(request: Request): Promise<Response> {
  try {
    checkCronSecret(request, process.env.CRON_SECRET);
    const result = await runReminders(storeFromEnv(), webPushSender(vapidFromEnv()));
    return json(result);
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e);
    console.error('Erinnerungslauf fehlgeschlagen', e);
    return errorResponse(new ApiError('upstream', 'Unerwarteter Serverfehler.'));
  }
}

/**
 * Erinnerungen in einer Function:
 * - POST subscribe   – Gerät anmelden (oder Zeit ändern)
 * - POST update      – Lernstand (gelernt am, Serie, fällig) oder Uhrzeit melden
 * - POST unsubscribe – Erinnerungen für dieses Gerät abschalten
 * - POST test        – sofort eine Testnachricht schicken
 * - GET  key, GET/POST cron (siehe oben)
 */
const handle = dispatch('action', {
  key: { GET: key },
  cron: { GET: cron, POST: cron },
  subscribe: { POST: jsonEndpoint(reminderSubscribeSchema, (r) => reminderApiFromEnv().subscribe(r), reminderDeps) },
  update: { POST: jsonEndpoint(reminderUpdateSchema, (r) => reminderApiFromEnv().update(r), reminderDeps) },
  unsubscribe: { POST: jsonEndpoint(reminderEndpointSchema, (r) => reminderApiFromEnv().unsubscribe(r), reminderDeps) },
  test: { POST: jsonEndpoint(reminderEndpointSchema, (r) => reminderApiFromEnv().test(r), reminderDeps) },
});

export const GET = handle;
export const POST = handle;
