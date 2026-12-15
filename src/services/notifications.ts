import { getToken } from 'firebase/messaging';
import type { SleepConfig, VocabCard } from '../types/vocab';
import { computeMemoryHealth, isInSleepWindow } from '../engine/srs';
import { getFirebaseMessagingSafe } from './firebase';

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  return await Notification.requestPermission();
}

export async function registerFcmPushToken(): Promise<string | null> {
  const messaging = await getFirebaseMessagingSafe();
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!messaging || !vapidKey) return null;

  try {
    const registration = await navigator.serviceWorker.register(
      `${import.meta.env.BASE_URL}firebase-messaging-sw.js`
    );
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    return token || null;
  } catch {
    return null;
  }
}

export async function sendLocalReminderNotification(title: string, body: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const base = import.meta.env.BASE_URL;
  const iconUrl = `${base}icons/icon-192.svg`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: iconUrl,
          badge: iconUrl,
          tag: 'vocabpulse-srs-reminder',
          data: { url: `${base}?action=rescue` },
        });
        return true;
      }
    }
    new Notification(title, { body, icon: iconUrl });
    return true;
  } catch {
    return false;
  }
}

export function checkAndNotifyDueCards(params: {
  cards: VocabCard[];
  sleep: SleepConfig;
  enabled: boolean;
  lastNotifiedAt?: number;
  onNotified: (ts: number) => void;
}): void {
  if (!params.enabled) return;
  const now = Date.now();
  if (isInSleepWindow(now, params.sleep)) return;
  // Throttle local reminders to at most once every 30 minutes
  if (params.lastNotifiedAt && now - params.lastNotifiedAt < 30 * 60 * 1000) return;

  const critical = params.cards.filter(
    (c) => c.srs.phase !== 'new' && computeMemoryHealth(c, now, params.sleep) < 30
  );
  const due = params.cards.filter((c) => c.srs.phase !== 'new' && c.srs.nextReviewAt <= now);

  if (critical.length > 0) {
    sendLocalReminderNotification(
      `🩺 ${critical.length} từ sắp quên dưới 30% máu!`,
      `Vào cứu ngay "${critical[0].word}" và ${Math.max(0, critical.length - 1)} từ khác để giữ vững chuỗi nhớ.`
    ).then((ok) => {
      if (ok) params.onNotified(now);
    });
  } else if (due.length >= 3) {
    sendLocalReminderNotification(
      `⏰ ${due.length} từ vựng đã đến giờ vàng ôn tập`,
      `Dành 2 phút ôn nhanh để đẩy từ sang trí nhớ dài hạn!`
    ).then((ok) => {
      if (ok) params.onNotified(now);
    });
  }
}
