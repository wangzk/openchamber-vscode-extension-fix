# OpenChamber VS Code Extension (standalone)

Standalone extraction of the **OpenChamber VS Code extension** (extension host,
webview, and runtime bridge for [OpenCode](https://opencode.ai)) from the
[openchamber monorepo](https://github.com/openchamber/openchamber).

## Structure

```
packages/
  vscode/                  VS Code extension host + webview (the extension itself)
    src/                   extension host (bridge runtimes, OpenCode process management)
    webview/               webview app (React) talking to the host over the bridge
  ui/                      shared OpenChamber UI (vendored from the monorepo, used by the webview)
  web/server/lib/opencode/provider-env-aliases.js
                           single shared runtime helper the extension host imports
scripts/dev-vscode.mjs     dev launcher: starts extension watchers + opens VS Code
```

The extension's own package manifest is `packages/vscode/package.json`.

## Prerequisites

- Node >= 22
- [Bun](https://bun.sh) >= 1.3.14

## Install

```sh
bun install
```

## Build

```sh
bun run vscode:build       # esbuild extension host + vite webview
bun run vscode:package     # produce a .vsix via @vscode/vsce
bun run vscode:type-check  # tsc on host + webview
```

## Dev (run the extension in VS Code)

```sh
bun run vscode:dev
```

This starts the extension watchers and the webview dev server, then opens a
new VS Code window with the extension loaded from
`packages/vscode` (`--extensionDevelopmentPath`). Override the `code` binary
with `OPENCHAMBER_VSCODE_BIN`.

## Upstream

Extracted from the `openchamber` monorepo at v1.18.2
(`packages/vscode`). Keep the folder layout intact: the extension host
imports `packages/web/server/lib/opencode/provider-env-aliases.js` and the
webview resolves `@openchamber/ui` to `packages/ui/src` through relative
aliases, so the relative layout is part of the build contract.
