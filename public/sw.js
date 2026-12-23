/* Service Worker for Bon Bon Chở Tết — Đinh Mùi 2027 NYE Web Push */

const DEFAULT_TITLE = "🎆 Chúc Mừng Năm Mới Đinh Mùi 2027!";
const DEFAULT_BODY =
  "Đã sang 00:00! Chạm vào đây để xem pháo hoa và mở lời chúc đầu năm nhé.";
const DEFAULT_ICON = "/icons/icon-192.png";
const DEFAULT_URL = "/";
const NYE_TAG = "tet-2027-nye";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: DEFAULT_TITLE,
    body: DEFAULT_BODY,
    url: DEFAULT_URL,
    icon: DEFAULT_ICON,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = {
          title: typeof parsed.title === "string" && parsed.title ? parsed.title : DEFAULT_TITLE,
          body: typeof parsed.body === "string" && parsed.body ? parsed.body : DEFAULT_BODY,
          url: typeof parsed.url === "string" && parsed.url ? parsed.url : DEFAULT_URL,
          icon: typeof parsed.icon === "string" && parsed.icon ? parsed.icon : DEFAULT_ICON,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) {
        payload.body = text;
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: DEFAULT_ICON,
      vibrate: [200, 100, 200],
      tag: NYE_TAG,
      renotify: true,
      data: {
        url: payload.url,
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawUrl =
    (event.notification.data && event.notification.data.url) || DEFAULT_URL;

  let targetUrl;
  try {
    targetUrl = new URL(rawUrl, self.location.origin);
  } catch {
    targetUrl = new URL(DEFAULT_URL, self.location.origin);
  }

  // Only allow same-origin navigation from notification click
  if (targetUrl.origin !== self.location.origin) {
    targetUrl = new URL(DEFAULT_URL, self.location.origin);
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          try {
            const clientUrl = new URL(client.url);
            if (clientUrl.origin === self.location.origin) {
              if (
                clientUrl.pathname !== targetUrl.pathname &&
                "navigate" in client
              ) {
                return client.navigate(targetUrl.href).then((navigated) =>
                  navigated ? navigated.focus() : client.focus()
                );
              }
              return client.focus();
            }
          } catch {
            // Ignore malformed client URLs
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl.href);
        }
        return undefined;
      })
  );
});
