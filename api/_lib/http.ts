import type { ApiErrorBody, ApiErrorCode } from './schemas.js';

const STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  rate_limited: 429,
  bad_request: 400,
  refused: 422,
  upstream: 502,
  not_configured: 500,
};

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const errorResponse = (e: ApiError): Response =>
  json({ error: e.code, message: e.message } satisfies ApiErrorBody, STATUS[e.code]);
