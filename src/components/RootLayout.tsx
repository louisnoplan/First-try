import { Outlet, ScrollRestoration } from 'react-router';

/** Neue Seiten öffnen oben, „Zurück“ stellt die alte Scrollposition wieder her. */
export function RootLayout() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  );
}
