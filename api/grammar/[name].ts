import { checkLibraryAccess } from '../_lib/grammarAccess.js';
import { libraryFromEnv, type GrammarLibrary } from '../_lib/grammarLibrary.js';
import { ApiError, errorResponse, json } from '../_lib/http.js';
import { dispatch } from '../_lib/router.js';

type Get = (library: GrammarLibrary, url: URL) => Response;

/** Zugang: siehe checkLibraryAccess (Hauptcode; Gäste nur mit GRAMMAR_GUEST_ACCESS=true). */
const withAccess =
  (get: Get, library: () => GrammarLibrary = libraryFromEnv) =>
  (request: Request): Response => {
    try {
      checkLibraryAccess(request);
      return get(library(), new URL(request.url));
    } catch (e) {
      if (e instanceof ApiError) return errorResponse(e);
      console.error('Grammatik-Bibliothek', e);
      return errorResponse(new ApiError('upstream', 'Unerwarteter Serverfehler.'));
    }
  };

const catalog: Get = (library) => json({ chapters: library.catalog() });

const chapter: Get = (library, url) => {
  const content = library.chapter(url.searchParams.get('id') ?? '');
  return content ? json(content) : json({ error: 'not_found', message: 'Dieses Kapitel gibt es nicht.' }, 404);
};

/**
 * Grammatik-Bibliothek in einer Function:
 * - GET /api/grammar/catalog        – Kapitel mit id, title, order, section, mode, topicCount, version
 * - GET /api/grammar/chapter?id=…   – ein ganzes Kapitel
 */
export const GET = dispatch('name', {
  catalog: { GET: withAccess(catalog) },
  chapter: { GET: withAccess(chapter) },
});
