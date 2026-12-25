import type { Session } from 'electron';

export function configureSession(session: Session): void {
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
  session.webRequest.onBeforeRequest(
    // These patterns DENY network traffic; they do not open WebSocket connections.
    // nosemgrep: javascript.lang.security.detect-insecure-websocket.detect-insecure-websocket
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_details, callback) => callback({ cancel: true }),
  );
}
