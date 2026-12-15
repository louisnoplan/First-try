import { checkAccessCode } from '../_lib/auth.js';
import { ApiError, errorResponse, json } from '../_lib/http.js';
import { redisFromEnv, vapidFromEnv } from '../_lib/pushServer.js';

/** GET /api/reminders/key – öffentlicher VAPID-Schlüssel (prüft auch, ob alles eingerichtet ist). */
export function GET(request: Request): Response {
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
