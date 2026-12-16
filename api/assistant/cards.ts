import { assistantFromEnv } from '../_lib/assistant.js';
import { envDeps, jsonEndpoint } from '../_lib/handler.js';
import { limiterFromEnv } from '../_lib/rateLimit.js';
import { MAX_FILE_REQUEST_BYTES, cardsFromSourceRequestSchema } from '../_lib/schemas.js';

/** POST /api/assistant/cards – Karten aus PDF, Bild oder Text vorschlagen (werden erst im Browser gespeichert). */
export const POST = jsonEndpoint(cardsFromSourceRequestSchema, (r) => assistantFromEnv().cardsFromSource(r), envDeps(() => limiterFromEnv()), {
  maxBytes: MAX_FILE_REQUEST_BYTES + 50_000,
  ownerOnly: true,
});
