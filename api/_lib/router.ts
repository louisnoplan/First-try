import { json } from './http.js';

/**
 * Mehrere Endpunkte in einer Serverless Function (Vercel Hobby erlaubt nur 12).
 * Die Datei heißt z. B. api/grade/[kind].ts; der Name kommt aus dem Query-Parameter,
 * den Vercel für das Pfadsegment setzt, oder notfalls aus dem letzten Pfadsegment.
 */
export type Handler = (request: Request) => Response | Promise<Response>;
export type Routes = Record<string, Partial<Record<'GET' | 'POST', Handler>>>;

export function routeName(request: Request, param: string): string {
  const url = new URL(request.url);
  const fromQuery = url.searchParams.get(param);
  if (fromQuery) return fromQuery;
  const segments = url.pathname.split('/').filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1] ?? '');
}

export function dispatch(param: string, routes: Routes): Handler {
  return (request) => {
    const name = routeName(request, param);
    const route = Object.hasOwn(routes, name) ? routes[name] : undefined;
    if (!route) return json({ error: 'not_found', message: 'Unbekannter Endpunkt.' }, 404);
    const handler = route[request.method as 'GET' | 'POST'];
    if (!handler) {
      const allow = Object.keys(route).join(', ');
      return new Response(JSON.stringify({ error: 'method_not_allowed', message: `Erlaubt: ${allow}` }), {
        status: 405,
        headers: { 'Content-Type': 'application/json; charset=utf-8', Allow: allow },
      });
    }
    return handler(request);
  };
}
