import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Button } from './Button';
import { Icon } from './Icon';

/** Fehlerseite statt weißem Bildschirm. Die Daten auf dem Gerät sind davon nicht betroffen. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  // Nach einem Update fehlen manchmal alte Programmteile ⇒ Neuladen hilft
  const outdated = error instanceof Error && /dynamically imported module|Importing a module script failed|Loading chunk/i.test(error.message);
  if (!notFound) console.error(error);
  return (
    <div className="pt-safe mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-slate-900 dark:text-primary-400">
        <Icon name={notFound ? 'search' : 'refresh'} className="size-8" />
      </div>
      <h1 className="text-xl font-semibold">{notFound ? 'Seite nicht gefunden' : outdated ? 'Neue Version verfügbar' : 'Da ist etwas schiefgelaufen'}</h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">
        {notFound
          ? 'Diese Seite gibt es nicht.'
          : outdated
            ? 'Die App wurde aktualisiert. Lade sie einmal neu.'
            : 'Deine Karten und dein Lernstand sind sicher. Lade die App neu – hilft das nicht, schreib dir kurz auf, was du gerade gemacht hast.'}
      </p>
      <div className="mt-6 flex w-full flex-col gap-3">
        {!notFound && (
          <Button block onClick={() => window.location.reload()}>
            Neu laden
          </Button>
        )}
        <Button block variant={notFound ? 'primary' : 'ghost'} onClick={() => window.location.assign('/')}>
          Zur Startseite
        </Button>
      </div>
    </div>
  );
}
