import { Capsule } from '../types';
import { NOTIFICATION_IDS } from '../constants';
import { areNativeNotificationsAvailable } from '../config/nativeFeatures';
import { safeRequire } from '../utils/safeRequire';

type NotifeeModule = typeof import('@notifee/react-native');

let cachedNotifee: NotifeeModule | null | undefined;

const getNotifee = (): NotifeeModule | null => {
  if (!areNativeNotificationsAvailable()) {
    return null;
  }

  if (cachedNotifee === undefined) {
    cachedNotifee = safeRequire<NotifeeModule>('@notifee/react-native');
  }

  return cachedNotifee ?? null;
};

class NotificationService {
  static async initialize(): Promise<void> {
    const notifee = getNotifee();
    if (!notifee) {
      if (__DEV__) {
        console.log('[NotificationService] Skipping notification initialization (mock mode).');
      }
      return;
    }

    try {
      await notifee.requestPermission();

      await notifee.createChannel({
        id: 'default',
        name: 'Capsule Notifications',
        importance: 4,
      });
    } catch (error) {
      console.error('Failed to initialize notifications:', error);
    }
  }

  static async scheduleUnlock(capsule: Capsule): Promise<void> {
    if (capsule.type !== 'future' || !capsule.unlockDate) {
      return;
    }

    const notifee = getNotifee();
    if (!notifee) {
      if (__DEV__) {
        console.log('[NotificationService] Notifications disabled, skipping schedule.');
      }
      return;
    }

    try {
      const notificationId = `${NOTIFICATION_IDS.FUTURE_UNLOCK}${capsule.id}`;

      await notifee.createTriggerNotification(
        {
          id: notificationId,
          title: 'Capsule Unlocked!',
          body: capsule.title || 'Your future message is ready to watch',
          android: {
            channelId: 'default',
            smallIcon: 'ic_launcher',
            pressAction: {
              id: 'default',
            },
          },
          ios: {
            sound: 'default',
          },
        },
        {
          type: notifee.TriggerType.TIMESTAMP,
          timestamp: capsule.unlockDate,
        },
      );
    } catch (error) {
      console.error('Failed to schedule unlock notification:', error);
    }
  }

  static async cancelUnlock(capsuleId: string): Promise<void> {
    const notifee = getNotifee();
    if (!notifee) {
      return;
    }

    try {
      const notificationId = `${NOTIFICATION_IDS.FUTURE_UNLOCK}${capsuleId}`;
      await notifee.cancelNotification(notificationId);
    } catch (error) {
      console.error('Failed to cancel unlock notification:', error);
    }
  }

  static async cancelAllNotifications(): Promise<void> {
    const notifee = getNotifee();
    if (!notifee) {
      return;
    }

    try {
      await notifee.cancelAllNotifications();
    } catch (error) {
      console.error('Failed to cancel all notifications:', error);
    }
  }
}

export default NotificationService;
