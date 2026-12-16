import type { ApiErrorBody, ApiErrorCode } from '../../api/_lib/schemas';

export type AiErrorKind = 'offline' | 'timeout' | 'no-code' | ApiErrorCode;

const MESSAGES: Record<AiErrorKind, string> = {
  offline: 'Keine Internetverbindung.',
  timeout: 'Die KI hat zu lange gebraucht.',
  'no-code': 'Kein Zugangscode eingerichtet.',
  unauthorized: 'Der Zugangscode stimmt nicht.',
  forbidden: 'Der Assistent ist nur mit dem Hauptzugang verfügbar.',
  rate_limited: 'Zu viele KI-Anfragen – bitte kurz warten.',
  bad_request: 'Die Anfrage war ungültig.',
  refused: 'Die KI hat die Bewertung abgelehnt.',
  upstream: 'Die KI ist gerade nicht erreichbar.',
  not_configured: 'Der Server ist noch nicht eingerichtet.',
};

export class AiRequestError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message = MESSAGES[kind],
  ) {
    super(message);
  }
  /** Lohnt ein späterer Versuch (z. B. aus der Warteschlange)? */
  get retryable(): boolean {
    return this.kind === 'offline' || this.kind === 'timeout' || this.kind === 'rate_limited' || this.kind === 'upstream';
  }
}

const TIMEOUT_MS = 30_000;

/** Ruft einen KI-Endpunkt auf. Wirft AiRequestError. */
export async function callAi<T>(path: string, accessCode: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<T> {
  if (!accessCode) throw new AiRequestError('no-code');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AiRequestError('offline');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Code': accessCode },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (e) {
    void e;
    throw new AiRequestError(controller.signal.aborted ? 'timeout' : 'offline');
  } finally {
    clearTimeout(timer);
  }
  if (res.ok) return (await res.json()) as T;
  let err: Partial<ApiErrorBody> = {};
  try {
    err = (await res.json()) as ApiErrorBody;
  } catch {
    /* z. B. HTML-Fehlerseite */
  }
  const kind: AiErrorKind = err.error ?? (res.status === 404 ? 'not_configured' : 'upstream');
  throw new AiRequestError(kind, err.message ?? MESSAGES[kind]);
}
