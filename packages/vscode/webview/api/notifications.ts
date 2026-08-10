import type { NotificationPayload, NotificationsAPI } from '@openchamber/ui/lib/api/types';
import { showExtensionNotification } from './bridge';

const showWebviewNotification = async (payload?: NotificationPayload): Promise<boolean> => {
  // Fallback for environments where the bridge is unavailable (dev server,
  // non-standard webview slots). In a real VS Code webview this never fires:
  // Notification.permission is stuck at default/denied.
  try {
    if (typeof Notification === 'undefined') {
      return false;
    }

    if (Notification.permission === 'default') {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        return false;
      }
    }

    if (Notification.permission !== 'granted') {
      return false;
    }

    const title = typeof payload?.title === 'string' && payload.title.trim().length > 0
      ? payload.title.trim()
      : 'OpenChamber';
    const body = typeof payload?.body === 'string' ? payload.body : '';

    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
};

export const createVSCodeNotificationsAPI = (): NotificationsAPI => ({
  async notifyAgentCompletion(payload?: NotificationPayload): Promise<boolean> {
    try {
      // Preferred path: the extension host shows the toast with the official
      // VS Code API (works in the sandboxed webview).
      const shown = await showExtensionNotification({
        title: typeof payload?.title === 'string' ? payload.title : undefined,
        body: typeof payload?.body === 'string' ? payload.body : undefined,
        sessionId: typeof payload?.sessionId === 'string' ? payload.sessionId : undefined,
        requireHidden: payload?.requireHidden === true ? true : undefined,
      });
      if (shown) {
        return true;
      }
      return await showWebviewNotification(payload);
    } catch {
      return false;
    }
  },

  // Notification capability lives in the extension host, not in the sandboxed
  // webview, so browser permission is no longer the gate.
  async canNotify(): Promise<boolean> {
    return true;
  },
});
