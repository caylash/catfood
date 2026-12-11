# Catfood

Desktop Lua and JSON editor built with Electron, Monaco, and Vite. The original Catfood source is licensed under the [MIT License](LICENSE).

## Editor features

- Lua completions, diagnostics, formatting, and symbol navigation.
- File explorer, tabs, search, keyboard shortcuts, and local history.
- Breakpoints, stepping, and local variable inspection.
- Local Lua debugger with Windows process isolation.
- Optional MCP editor context and reviewed edit proposals.

## Downloads

The source and lockfile are the primary distribution. Once releases are published, the optional Windows x64 editor ZIP and its SHA-256 checksum are built by GitHub Actions from the release's source revision. Extract the entire ZIP and open `Catfood.exe` from the extracted directory. No installer or administrator access is needed for the usual editor workflow.

This download is an **unsigned standalone editor** with its local Lua debugger, not the game-connected native runtime. Code signing is not required for this project. Windows may warn about unsigned downloads; build from source if you prefer. The checksum checks file integrity, not publisher identity.

## Build from source

### Prerequisites

- Node.js **24.20.0** (and its bundled npm).
- For the Windows x64 desktop editor and local debugger: Visual Studio 2022 or Build Tools 2022 with the Desktop development with C++ workload, Windows SDK, x64 MSVC tools, and CMake 3.20 or newer.

From the root of a clean source checkout:

```powershell
npm ci --ignore-scripts --no-audit
node node_modules/electron/install.js
npm run test:editor
npm run build
npm run luajit:build
npm run sandbox:build
npm start
```

The editor's renderer and pure JavaScript tests can be built and run independently of the Windows debugger. The local debugger requires Windows; neither Minecraft nor Java is required for the standalone editor.

To build the same unsigned Windows editor convenience download as CI:

```powershell
npm run package:editor:win
npm run sandbox:test
npm run debug:test
npm run verify:editor-package
```

The ZIP, checksum, and unpacked app are written under `release/editor/`. The check verifies packaged notices and launches the unpacked editor's smoke test. See [contributing](CONTRIBUTING.md) for the full verification and formatting commands.

## Project layout

| Directory | Purpose |
| --- | --- |
| `src/` | Renderer, styles, and editor modules |
| `tests/editor/` | Editor and security regression tests |
| `scripts/` | Build, license inventory, and development checks |
| `local-sandbox/` | Standalone Windows debugger isolation |
| `assets/` | Icons and fonts |
| `docs/` | Project documentation |
| `.github/` | Clean-checkout CI and source formatting checks |

Generated files, private Lua examples, and unrelated local experiments are kept out of source control. The publication contains the product source and its necessary build and test infrastructure, not the private example-script collection.

## Documentation

- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [Release checklist](docs/release-checklist.md)
- [Native source contracts](docs/native-source-contracts.md)
- [Native source inventory](docs/native-source-inventory.json)

Catfood's original code uses the [MIT license](LICENSE). Third-party components retain their individual licenses and notices. See the release checklist for unresolved source-provenance checks before publication.
