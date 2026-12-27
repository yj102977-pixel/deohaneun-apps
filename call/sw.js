const CACHE_NAME = 'deohaneun-call-v10';
const VAPID_PUBLIC_KEY = 'BOcgS_T8FVQN3_3aB4rZAORbM7KmkWDnNoa_WM6LWoC9ctpJ9roHb08pD6F5Q2dlwKsQt-5MVAD7r9DK6Baijvo';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Network-first so mobile phones always pick up updates immediately
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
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
      let hasVisibleClient = false;
      try {
        const openClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const c of openClients) {
          if (c.visibilityState === 'visible') hasVisibleClient = true;
          c.postMessage({ type: 'push_wakeup' });
        }
      } catch (_) {}

      const isTestPush = String(data.tag || '').startsWith('test-');
      if (self.navigator) {
        if (isTestPush || hasVisibleClient) {
          if (typeof self.navigator.clearAppBadge === 'function') {
            try { await self.navigator.clearAppBadge(); } catch (_) {}
          }
        } else if (typeof self.navigator.setAppBadge === 'function') {
          try { await self.navigator.setAppBadge(1); } catch (_) {}
        }
      }

      await self.registration.showNotification(data.title, {
        body: data.body,
        icon: './icon-192.png',
        badge: './icon-192.png',
        tag: data.tag || 'churchcall-alert',
        renotify: true,
        requireInteraction: true,
        vibrate: data.urgent ? [260, 100, 260, 100, 420] : [200, 90, 240],
        data: { url: data.url || './?role=staff' }
      });
    })()
  );
});

// Tapping any lock-screen push opens/focuses the Staff receiver screen directly
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './?role=staff';
  event.waitUntil(
    (async () => {
      if (self.navigator && typeof self.navigator.clearAppBadge === 'function') {
        try { await self.navigator.clearAppBadge(); } catch (_) {}
      }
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
