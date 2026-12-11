# Catfood

Desktop Lua and JSON editor built with Electron, Monaco, and Vite. The original Catfood source is licensed under the [MIT License](LICENSE).

## Editor features

- Lua completions, diagnostics, formatting, and symbol navigation.
- File explorer, tabs, search, keyboard shortcuts, and local history.
- Breakpoints, stepping, and local variable inspection.
- Local Lua debugger with Windows process isolation.
- Optional MCP editor context and reviewed edit proposals.

## Build from source

Catfood must be built from source.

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

See [contributing](CONTRIBUTING.md) for the full verification and formatting commands.

## Project layout

| Directory | Purpose |
| --- | --- |
| `src/` | Renderer, styles, and editor modules |
| `tests/editor/` | Editor and security regression tests |
| `scripts/` | Build, license inventory, and development checks |
| `local-sandbox/` | Standalone Windows debugger isolation |
| `assets/` | Icons and fonts |
| `docs/` | Project documentation |

Generated files, private Lua examples, and unrelated local experiments are kept out of source control. The publication contains the product source and its necessary build and test infrastructure, not the private example-script collection.

## Documentation

- [Catfood documentation](https://catfood.gitbook.io/catfood-docs)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [Release checklist](docs/release-checklist.md)
- [Native source contracts](docs/native-source-contracts.md)
- [Native source inventory](docs/native-source-inventory.json)

Catfood's original code uses the [MIT license](LICENSE). Third-party components retain their individual licenses and notices. See the release checklist for unresolved source-provenance checks before publication.
