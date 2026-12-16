import { assistantFromEnv } from '../_lib/assistant.js';
import { envDeps, jsonEndpoint } from '../_lib/handler.js';
import { limiterFromEnv } from '../_lib/rateLimit.js';
import { suggestRequestSchema } from '../_lib/schemas.js';

/** POST /api/assistant/suggest – Vorschläge für leere Felder im Kartenformular. */
export const POST = jsonEndpoint(suggestRequestSchema, (r) => assistantFromEnv().suggest(r), envDeps(() => limiterFromEnv()), {
  ownerOnly: true,
});
