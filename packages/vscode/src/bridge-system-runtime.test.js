import { beforeEach, describe, expect, mock, test } from 'bun:test';

const executeCommand = mock(async () => undefined);
const showInformationMessage = mock(async () => undefined);
const getConfiguration = mock(() => ({ get: () => true }));
let vscodeWindowFocused = false;

class Position {
  constructor(line, character) {
    this.line = line;
    this.character = character;
  }
}

class Range {
  constructor(start, end) {
    this.start = start;
    this.end = end;
  }
}

mock.module('vscode', () => ({
  commands: { executeCommand },
  window: {
    state: {
      get focused() {
        return vscodeWindowFocused;
      },
    },
    showInformationMessage,
  },
  workspace: {
    workspaceFolders: [],
    getConfiguration,
  },
  l10n: {
    t: (key) => key,
  },
  Uri: {
    file: (fsPath) => ({ scheme: 'file', fsPath }),
  },
  Position,
  Range,
}));

mock.module('./opencodeConfig', () => ({
  removeProviderConfig: mock(),
  getProviderSources: mock(),
  upsertProviderConfig: mock(),
}));
mock.module('./opencodeAuth', () => ({
  getProviderAuth: mock(),
  removeProviderAuth: mock(),
}));
mock.module('./quotaProviders', () => ({
  fetchQuotaForProvider: mock(),
  listConfiguredQuotaProviders: mock(),
}));
mock.module('./opencodeGoQuota', () => ({ fetchOpenCodeGoUsage: mock() }));
mock.module('./quotaCredentials', () => ({
  credentialStatus: mock(),
  deleteCredential: mock(),
  importCursorCredential: mock(),
  normalizeCredential: mock(),
  readCredential: mock(),
  validateCredential: mock(),
  writeCredential: mock(),
}));
mock.module('./sessionActivityWatcher', () => ({ getSessionActivitySnapshot: mock() }));

const { handleSystemBridgeMessage } = await import('./bridge-system-runtime.ts');

const deps = {
  resolveUserPath: (value) => value,
  fetchModelsMetadata: async () => ({}),
  updateCheckUrl: 'https://example.com/update-check',
  clientReloadDelayMs: 800,
};

describe('VS Code system bridge editor:openFile', () => {
  beforeEach(() => {
    executeCommand.mockClear();
  });

  test('uses vscode.open so VS Code can select the notebook editor', async () => {
    const response = await handleSystemBridgeMessage({
      id: 'open-notebook',
      type: 'editor:openFile',
      payload: { path: '/workspace/notebook.ipynb' },
    }, undefined, deps);

    expect(response).toEqual({ id: 'open-notebook', type: 'editor:openFile', success: true });
    expect(executeCommand).toHaveBeenCalledWith(
      'vscode.open',
      { scheme: 'file', fsPath: '/workspace/notebook.ipynb' },
      {},
    );
  });

  test('preserves line and column selection for regular files', async () => {
    await handleSystemBridgeMessage({
      id: 'open-text',
      type: 'editor:openFile',
      payload: { path: '/workspace/source.ts', line: 4, column: 7 },
    }, undefined, deps);

    const position = new Position(3, 7);
    expect(executeCommand).toHaveBeenCalledWith(
      'vscode.open',
      { scheme: 'file', fsPath: '/workspace/source.ts' },
      { selection: new Range(position, position) },
    );
  });
});

describe('VS Code system bridge api:notifications:show', () => {
  beforeEach(() => {
    executeCommand.mockClear();
    showInformationMessage.mockClear();
    getConfiguration.mockClear();
    getConfiguration.mockReturnValue({ get: () => true });
    vscodeWindowFocused = false;
  });

  test('returns shown:false when openchamber.desktopNotifications is disabled', async () => {
    getConfiguration.mockReturnValue({ get: () => false });

    const response = await handleSystemBridgeMessage({
      id: 'notify-disabled',
      type: 'api:notifications:show',
      payload: { title: 'Agent is ready', body: 'done', sessionId: 's1' },
    }, undefined, deps);

    expect(response).toEqual({
      id: 'notify-disabled',
      type: 'api:notifications:show',
      success: true,
      data: { shown: false },
    });
    expect(showInformationMessage).not.toHaveBeenCalled();
  });

  test('returns shown:false when requireHidden is set and the window is focused', async () => {
    vscodeWindowFocused = true;

    const response = await handleSystemBridgeMessage({
      id: 'notify-hidden',
      type: 'api:notifications:show',
      payload: { title: 'Agent is ready', sessionId: 's1', requireHidden: true },
    }, undefined, deps);

    expect(response.data).toEqual({ shown: false });
    expect(showInformationMessage).not.toHaveBeenCalled();
  });

  test('shows an information message and opens the session when Open is chosen', async () => {
    showInformationMessage.mockResolvedValueOnce('Open');

    const response = await handleSystemBridgeMessage({
      id: 'notify-show',
      type: 'api:notifications:show',
      payload: { title: 'Agent is ready', body: 'completed the task', sessionId: 's1' },
    }, undefined, deps);

    expect(response).toEqual({
      id: 'notify-show',
      type: 'api:notifications:show',
      success: true,
      data: { shown: true },
    });
    expect(showInformationMessage).toHaveBeenCalledWith(
      'Agent is ready',
      { detail: 'completed the task', modal: false },
      'Open',
    );
    expect(executeCommand).toHaveBeenCalledWith('openchamber.openSessionInEditor', 's1');
  });

  test('shows a toast without opening a session when no sessionId is present', async () => {
    const response = await handleSystemBridgeMessage({
      id: 'notify-no-session',
      type: 'api:notifications:show',
      payload: { title: 'Agent is ready' },
    }, undefined, deps);

    expect(response.data).toEqual({ shown: true });
    expect(showInformationMessage).toHaveBeenCalledWith(
      'Agent is ready',
      { detail: '', modal: false },
      'Open',
    );
    expect(executeCommand).not.toHaveBeenCalled();
  });
});
