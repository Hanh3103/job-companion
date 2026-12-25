import test from 'node:test';
import assert from 'node:assert/strict';
import type { Session } from 'electron';
import { configureSession } from '../src/main/infrastructure/security/configureSession';

type PermissionRequest = (contents: unknown, permission: string, callback: (allowed: boolean) => void) => void;
type RequestListener = (details: { url: string }, callback: (result: { cancel: boolean }) => void) => void;

interface Registrations {
  permissionRequest?: PermissionRequest;
  permissionCheck?: () => boolean;
  filter?: { urls: string[] };
  request?: RequestListener;
}

function fixture(): Registrations {
  const registrations: Registrations = {};
  // The stub implements only the Session methods used by configureSession.
  const session = {
    setPermissionRequestHandler(handler: PermissionRequest): void {
      registrations.permissionRequest = handler;
    },
    setPermissionCheckHandler(handler: () => boolean): void {
      registrations.permissionCheck = handler;
    },
    webRequest: {
      onBeforeRequest(filter: { urls: string[] }, listener: RequestListener): void {
        registrations.filter = filter;
        registrations.request = listener;
      },
    },
  } as unknown as Session;
  configureSession(session);
  return registrations;
}

test('session configuration denies permission requests and permission checks', () => {
  const registrations = fixture();
  const request = registrations.permissionRequest;
  const check = registrations.permissionCheck;
  assert.ok(request);
  assert.ok(check);
  const decisions: boolean[] = [];
  request({}, 'geolocation', allowed => decisions.push(allowed));
  assert.deepEqual(decisions, [false]);
  assert.equal(check(), false);
});

test('the network filter still cancels insecure and secure HTTP and WebSocket requests', () => {
  const registrations = fixture();
  const request = registrations.request;
  assert.ok(request);
  const protocols = ['http:', 'https:', 'ws:', 'wss:'];
  assert.deepEqual(registrations.filter?.urls, protocols.map(protocol => protocol + '//*/*'));
  for (const protocol of protocols) {
    const decisions: { cancel: boolean }[] = [];
    request({ url: protocol + '//fixture.invalid/resource' }, result => decisions.push(result));
    assert.deepEqual(decisions, [{ cancel: true }]);
  }
});
