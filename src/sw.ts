/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

// App-Shell vorab cachen ⇒ App startet ohne Internet
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Alle Seitenaufrufe (außer API) offline aus der gecachten index.html bedienen
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api\//, /^\/\.well-known\//],
  }),
);

// Update erst aktivieren, wenn der Nutzer im Hinweis auf „Aktualisieren“ tippt
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Lernerinnerungen: Titel/Text/Ziel kommen vom Server (api/reminders/cron)
self.addEventListener('push', (event) => {
  const data = (() => {
    try {
      return event.data?.json() as { title?: string; body?: string; url?: string } | undefined;
    } catch {
      return { body: event.data?.text() };
    }
  })();
  event.waitUntil(
    self.registration.showNotification(data?.title ?? 'Zeit zu lernen', {
      body: data?.body ?? 'Deine Karteikarten warten auf dich.',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: data?.url ?? '/' },
      tag: 'study-reminder',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windows[0];
      if (existing) {
        await existing.focus();
        await existing.navigate(url);
      } else {
        await self.clients.openWindow(url);
      }
    })(),
  );
});
