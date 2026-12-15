import { ApiError, errorResponse, json } from '../_lib/http.js';
import { checkCronSecret, storeFromEnv, vapidFromEnv, webPushSender } from '../_lib/pushServer.js';
import { runReminders } from '../_lib/reminders.js';

/**
 * GET/POST /api/reminders/cron – vom Zeitdienst (z. B. cron-job.org, alle 15 Minuten) aufgerufen.
 * Braucht „Authorization: Bearer <CRON_SECRET>“.
 */
async function handle(request: Request): Promise<Response> {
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

export const GET = handle;
export const POST = handle;
