import * as vscode from 'vscode';

/**
 * Extension-host notification implementation for the VS Code extension.
 *
 * The webview cannot show notifications: it runs in a sandboxed iframe whose
 * `Notification.permission` is stuck at `default`/`denied` (cross-origin
 * iframes are never granted the browser notification permission). Instead of
 * using the browser Web `Notification` API, the webview forwards notification
 * payloads over the bridge (`api:notifications:show`) and this module displays
 * them with the official VS Code API (`vscode.window.showInformationMessage`).
 */

export type ExtensionNotificationPayload = {
  title?: unknown;
  body?: unknown;
  sessionId?: unknown;
  requireHidden?: unknown;
};

const DESKTOP_NOTIFICATIONS_CONFIG_KEY = 'desktopNotifications';

export async function showExtensionNotification(
  payload: unknown,
): Promise<boolean> {
  const candidate = payload && typeof payload === 'object'
    ? (payload as ExtensionNotificationPayload)
    : undefined;
  try {
    // VS Code settings kill switch (`openchamber.desktopNotifications`).
    const config = vscode.workspace.getConfiguration('openchamber');
    if (config.get<boolean>(DESKTOP_NOTIFICATIONS_CONFIG_KEY, true) === false) {
      return false;
    }

    // Mirror the desktop runtime: when the window is focused and the user chose
    // "hidden-only", skip the toast (the UI is already visible).
    if (candidate?.requireHidden === true && vscode.window.state.focused) {
      return false;
    }

    const title = typeof candidate?.title === 'string' && candidate.title.trim().length > 0
      ? candidate.title.trim()
      : 'OpenChamber';
    const body = typeof candidate?.body === 'string' ? candidate.body.trim() : '';
    const sessionId = typeof candidate?.sessionId === 'string' && candidate.sessionId.trim().length > 0
      ? candidate.sessionId.trim()
      : '';

    const openLabel = vscode.l10n.t('Open');
    const action = await vscode.window.showInformationMessage(
      title,
      { detail: body, modal: false },
      openLabel,
    );

    if (action === openLabel) {
      if (sessionId) {
        // Jump straight to the session in an editor panel.
        await vscode.commands.executeCommand('openchamber.openSessionInEditor', sessionId);
      } else {
        // No session context: just reveal the sidebar chat view.
        await vscode.commands.executeCommand('openchamber.openSidebar');
      }
    }
    return true;
  } catch {
    // Bridge/notification must never crash the extension host. Callers degrade
    // to the webview browser fallback (or silence) when we return false.
    return false;
  }
}
