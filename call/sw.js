const CACHE_NAME = 'deohaneun-call-v16';
const VAPID_PUBLIC_KEY = 'BOcgS_T8FVQN3_3aB4rZAORbM7KmkWDnNoa_WM6LWoC9ctpJ9roHb08pD6F5Q2dlwKsQt-5MVAD7r9DK6Baijvo';
const ASSETS = ['./', './index.html', '../church-gate.js?v=1', './styles.css?v=16', './moti.css?v=16', './moti.js?v=16', './app.js?v=16', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

async function forceClearAllBadgesAndNotifications(closeExisting = true) {
  if (self.navigator) {
    if (typeof self.navigator.clearAppBadge === 'function') {
      try { await self.navigator.clearAppBadge(); } catch (_) {}
    }
    if (typeof self.navigator.setAppBadge === 'function') {
      try { await self.navigator.setAppBadge(0); } catch (_) {}
    }
  }
  if (!closeExisting) return;
  try {
    const notes = await self.registration.getNotifications();
    for (const n of notes) {
      try { n.close(); } catch (_) {}
    }
  } catch (_) {}
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const ks = await caches.keys();
      await Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
      await forceClearAllBadgesAndNotifications();
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'clear_badge') {
    // Clear badge immediately without cutting off an active incoming vibration
    e.waitUntil(forceClearAllBadgesAndNotifications(false));
  }
});

// Network-first with no-cache so iOS Safari never serves stale 10-minute GitHub Pages cache
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});

// Official Apple APNs / Google FCM Web Push receiver (works even when app is completely closed!)
self.addEventListener('push', (event) => {
  let data = {
    title: '더하는교회호출',
    body: '목사님 호출이 도착했습니다.',
    tag: 'churchcall-alert',
    urgent: false,
    url: './?role=staff'
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      data = Object.assign(data, parsed);
    }
  } catch (_) {
    if (event.data) data.body = event.data.text();
  }

  event.waitUntil(
    (async () => {
      // 1. Display OS notification FIRST with clean Apple APNs/FCM defaults (no silent flag interference!)
      await self.registration.showNotification(data.title, {
        body: data.body,
        icon: './icon-192.png',
        badge: './icon-192.png',
        tag: 'push-' + (data.tag || Date.now()),
        renotify: true,
        vibrate: data.urgent ? [320, 110, 320, 110, 480] : [260, 110, 300],
        data: { url: data.url || './?role=staff' }
      });

      // 2. Wake open clients & keep badge clean AFTER OS notification has triggered sound/haptics
      try {
        const openClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const c of openClients) {
          c.postMessage({ type: 'push_wakeup' });
        }
      } catch (_) {}

      if (self.navigator) {
        if (typeof self.navigator.clearAppBadge === 'function') {
          try { await self.navigator.clearAppBadge(); } catch (_) {}
        }
        if (typeof self.navigator.setAppBadge === 'function') {
          try { await self.navigator.setAppBadge(0); } catch (_) {}
        }
      }
    })()
  );
});

// Tapping any lock-screen push opens/focuses the Staff receiver screen directly
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './?role=staff';
  event.waitUntil(
    (async () => {
      await forceClearAllBadgesAndNotifications();
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        if (client.url.includes('/call') && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })()
  );
});

// Automatically re-subscribe if Apple APNs or Google FCM rotates push keys in the background
self.addEventListener('pushsubscriptionchange', (event) => {
  const b64ToBytes = (str) => {
    const pad = '='.repeat((4 - (str.length % 4)) % 4);
    const raw = atob((str + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  };
  event.waitUntil(
    (async () => {
      try {
        const sub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY)
        });
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const c of clients) {
          c.postMessage({ type: 'push_resubscribed', subscription: sub.toJSON() });
        }
      } catch (_) {}
    })()
  );
});
