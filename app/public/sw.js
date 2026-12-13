// Service worker de FriendTrip : affiche les notifications envoyées par le serveur.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'FriendTrip', body: event.data ? event.data.text() : '' }; }
  const scope = self.registration.scope.replace(/\/$/, '');
  event.waitUntil(self.registration.showNotification(data.title || 'FriendTrip', {
    body: data.body || '',
    icon: scope + '/icon-192.png',
    badge: scope + '/icon-192.png',
    tag: data.tag || undefined,
    data: { url: scope + (data.url || '/') },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) { await w.focus(); if ('navigate' in w) { try { await w.navigate(url); } catch {} } return; }
    }
    await self.clients.openWindow(url);
  })());
});
