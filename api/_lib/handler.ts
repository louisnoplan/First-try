import type { z } from 'zod';
import { OWNER_ONLY_MESSAGE, checkAccessCode } from './auth.js';
import { ApiError, errorResponse, json } from './http.js';
import type { RateLimiter } from './rateLimit.js';

export interface Deps {
  accessCode: string | undefined;
  limiter: () => RateLimiter;
}

const MAX_BODY_BYTES = 20_000;

export interface EndpointOptions {
  /** Größere Anfragen erlauben (Datei-Uploads) */
  maxBytes?: number;
  /** Nur mit dem Hauptcode, nicht mit Gast-Codes (KI-Erstellung kostet unbegrenzt) */
  ownerOnly?: boolean;
}

/** Gemeinsamer Ablauf: Zugangscode → Größe/Format prüfen → Rate-Limit → Aufgabe. */
export function jsonEndpoint<S extends z.ZodType, R>(
  schema: S,
  run: (input: z.infer<S>) => Promise<R>,
  deps: () => Deps,
  options: EndpointOptions = {},
) {
  const maxBytes = options.maxBytes ?? MAX_BODY_BYTES;
  return async (request: Request): Promise<Response> => {
    try {
      const d = deps();
      const role = checkAccessCode(request, d.accessCode);
      if (options.ownerOnly && role !== 'owner') throw new ApiError('forbidden', OWNER_ONLY_MESSAGE);
      const raw = await request.text();
      if (raw.length > maxBytes) throw new ApiError('bad_request', 'Die Anfrage ist zu groß.');
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        throw new ApiError('bad_request', 'Ungültiges JSON.');
      }
      const parsed = schema.safeParse(body);
      if (!parsed.success) throw new ApiError('bad_request', 'Die Anfrage ist unvollständig oder ungültig.');
      await d.limiter().hit();
      return json(await run(parsed.data));
    } catch (e) {
      if (e instanceof ApiError) return errorResponse(e);
      console.error('Unerwarteter Fehler', e);
      return errorResponse(new ApiError('upstream', 'Unerwarteter Serverfehler.'));
    }
  };
}

export const envDeps = (limiter: () => RateLimiter) => (): Deps => ({ accessCode: process.env.APP_ACCESS_CODE, limiter });
