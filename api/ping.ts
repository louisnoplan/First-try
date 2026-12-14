import { checkAccessCode } from './_lib/auth.js';
import { ApiError, errorResponse, json } from './_lib/http.js';

/** GET /api/ping – prüft den Zugangscode und ob der Server eingerichtet ist (ohne KI-Aufruf). */
export function GET(request: Request): Response {
  try {
    checkAccessCode(request, process.env.APP_ACCESS_CODE);
    if (!process.env.ANTHROPIC_API_KEY) throw new ApiError('not_configured', 'Der Server ist noch nicht eingerichtet (ANTHROPIC_API_KEY fehlt).');
    return json({ ok: true });
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e);
    throw e;
  }
}
