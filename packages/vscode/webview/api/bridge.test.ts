import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';

// The bridge module caches the acquired VS Code API singleton on first use and
// binds its message listener to the window that existed at import time, so all
// tests must share one harness (window + acquireVsCodeApi + captured messages)
// rather than redefining the globals per test.

const originalWindow = globalThis.window;
const originalAcquire = (globalThis as typeof globalThis & { acquireVsCodeApi?: unknown }).acquireVsCodeApi;
const messages: unknown[] = [];

Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: new EventTarget(),
});
Object.defineProperty(globalThis, 'acquireVsCodeApi', {
  configurable: true,
  value: () => ({
    postMessage: (message: unknown) => messages.push(message),
    getState: () => undefined,
    setState: () => undefined,
  }),
});

const { sendBridgeMessageWithOptions, showExtensionNotification, startSseProxy } = await import('./bridge');

after(() => {
  Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
  Object.defineProperty(globalThis, 'acquireVsCodeApi', { configurable: true, value: originalAcquire });
});

describe('VS Code webview bridge requests', () => {
  test('rejects immediately when signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await Promise.race([
      sendBridgeMessageWithOptions('api:proxy', undefined, { signal: controller.signal }).then(
        () => 'resolved',
        (error: unknown) => error,
      ),
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 20)),
    ]);

    assert.ok(result instanceof DOMException);
    assert.equal(result.name, 'AbortError');

    const before = messages.length;
    const startPromise = startSseProxy({ path: '/global/event', streamId: 'sse_webview_1_1' });
    const request = messages[before] as { id: string; payload?: { streamId?: string } };
    assert.equal(request.payload?.streamId, 'sse_webview_1_1');
    globalThis.window.dispatchEvent(new MessageEvent('message', {
      data: {
        id: request.id,
        type: 'api:sse:start',
        success: true,
        data: { status: 200, headers: {}, streamId: 'sse_webview_1_1' },
      },
    }));
    assert.equal((await startPromise).streamId, 'sse_webview_1_1');
  });

  test('showExtensionNotification forwards the payload and resolves from the host response', async () => {
    messages.length = 0;
    const shownPromise = showExtensionNotification({ title: 'Agent is ready', body: 'done', sessionId: 's1' });
    const request = messages[0] as { id: string; type: string; payload?: Record<string, unknown> };

    assert.equal(request.type, 'api:notifications:show');
    assert.equal(request.payload?.title, 'Agent is ready');
    assert.equal(request.payload?.body, 'done');
    assert.equal(request.payload?.sessionId, 's1');
    assert.equal(request.payload?.requireHidden, undefined);

    globalThis.window.dispatchEvent(new MessageEvent('message', {
      data: {
        id: request.id,
        type: 'api:notifications:show',
        success: true,
        data: { shown: true },
      },
    }));
    assert.equal(await shownPromise, true);
  });

  test('showExtensionNotification resolves false when the host declined to show', async () => {
    messages.length = 0;
    const shownPromise = showExtensionNotification({ title: 'Agent is ready', requireHidden: true });
    const request = messages[0] as { id: string };

    globalThis.window.dispatchEvent(new MessageEvent('message', {
      data: {
        id: request.id,
        type: 'api:notifications:show',
        success: true,
        data: { shown: false },
      },
    }));
    assert.equal(await shownPromise, false);
  });
});
