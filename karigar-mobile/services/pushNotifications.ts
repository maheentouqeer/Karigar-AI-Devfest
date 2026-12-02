// import { useStore } from '../store';

/**
 * Replacement for expo-notifications.
 * Since Expo Go SDK 53 crashes with expo-notifications, we use an in-app
 * global toast system managed by the store.
 */

export async function scheduleLocalNotification(
  title: string,
  body: string,
  options?: { enabled?: boolean, notify?: (t: string, b: string, type: any) => void }
): Promise<void> {
  if (options?.enabled === false) return;
  if (options?.notify) {
    options.notify(title, body, 'info');
  }
}
