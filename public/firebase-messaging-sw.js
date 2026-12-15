/* Firebase Cloud Messaging Service Worker (active when Firebase config is injected or fetched) */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { title: 'VocabPulse', body: 'Đến giờ ôn từ vựng rồi!' } };
  }

  const notif = payload.notification || {};
  const title = notif.title || 'VocabPulse — Nhắc ôn từ vựng';
  const body = notif.body || 'Có từ vựng đang giảm máu trí nhớ, vào cứu ngay!';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: './icons/icon-192.svg',
      badge: './icons/icon-192.svg',
      data: { url: './?action=rescue' },
      tag: 'vocabpulse-srs-reminder',
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0 && 'focus' in clients[0]) {
        return clients[0].focus();
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./?action=rescue');
      }
    })
  );
});
