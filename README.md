# Catfood — Open-Source Modular Lua Executor & IDE for Minecraft

**Catfood** is an open-source, modular Lua executor, desktop editor, and local debugger built for **Minecraft 1.8.9** (**Forge** and **OneClient**) using **LuaJIT**, **Electron**, **Monaco**, and **Vite**. Write, test, and step-debug Lua scripts in an isolated Windows sandbox before running them in-game—or use the standalone editor without Minecraft or Java installed.
The original Catfood source is licensed under the [MIT License](licenses/LICENSE).

![Catfood IDE showing a Lua script](assets/ide-screenshot.png)

## Editor features

- Lua completions, diagnostics, formatting, and symbol navigation.
- File explorer, tabs, search, keyboard shortcuts, and local history.
- Breakpoints, stepping, and local variable inspection.
- Local Lua debugger with Windows process isolation.
- Optional MCP editor context and reviewed edit proposals.

The local debugger can pause a script and inspect its variables:

![Catfood debugger paused on a Lua script](assets/debugger-screenshot.png)

## Download for Windows x64

Download the portable EXE from [GitHub Releases](https://github.com/caylash/catfood/releases/latest) and run it without installing anything. The unsigned EXE includes the standalone editor and local debugger. It leaves out the in-game mapper.

## Build from source

### Prerequisites

- Node.js **24.20.0** (and its bundled npm).
- For the Windows x64 desktop editor and local debugger: Visual Studio 2022 or Build Tools 2022 with the Desktop development with C++ workload, Windows SDK, x64 MSVC tools, and CMake 3.20 or newer.

### Build a portable Windows EXE

From the root of a clean checkout on Windows x64, run:

```powershell
npm ci --ignore-scripts --no-audit
node node_modules/electron/install.js
npm run build:exe
```

Open `release/editor/Catfood-Editor-<version>-portable.exe` to run the standalone editor and local debugger. This build leaves out the in-game mapper.

### Run from source

From the root of a clean source checkout:

```powershell
npm ci --ignore-scripts --no-audit
node node_modules/electron/install.js
npm run build
npm run luajit:build
npm run sandbox:build
npm start
```

The editor's renderer can be built independently of the Windows debugger. The local debugger requires Windows; neither Minecraft nor Java is required for the standalone editor.

See [contributing](CONTRIBUTING.md) for the full verification and formatting commands.

## Project layout

| Directory | Purpose |
| --- | --- |
| `src/` | Renderer, styles, and editor modules |
| `scripts/` | Build, license inventory, and development checks |
| `local-sandbox/` | Standalone Windows debugger isolation |
| `assets/` | Icons and fonts |
| `licenses/` | License notices and source inventory |

Generated files, private Lua examples, and unrelated local experiments are kept out of source control. The publication contains the product source and its necessary build and test infrastructure, not the private example-script collection.

## Documentation

- [Catfood documentation](https://catfood.gitbook.io/catfood-docs)
- [Contributing](CONTRIBUTING.md)
- [Third-party notices](licenses/THIRD_PARTY_NOTICES.md)
- [Native source inventory](licenses/native-source-inventory.json)

Catfood's original code uses the [MIT license](licenses/LICENSE). Third-party components retain their individual licenses and notices. See the native source inventory for unresolved provenance checks.
