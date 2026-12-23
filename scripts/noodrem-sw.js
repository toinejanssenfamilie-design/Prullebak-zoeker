// NOODREM. Vervangt sw.js als een versie stuk is: wist de bewaarde app en haalt zichzelf weg.
// Bewaarde bakken en instellingen (localStorage) blijven staan. Gebruik: zie OFFLINE.md.
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('prullenbak-')) await caches.delete(n);
  const open = await self.clients.matchAll({ type: 'window' });   // alleen schermen met de oude versie, dus geen lus
  await self.registration.unregister();
  for (const c of open) { const u = new URL(c.url); u.searchParams.set('opnieuw', Date.now()); c.navigate(u.href).catch(() => {}); }
})()));
