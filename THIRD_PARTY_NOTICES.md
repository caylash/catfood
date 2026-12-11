# Third-party notices

Catfood's original code and documentation are covered by the [MIT license](LICENSE). That license does not replace upstream licenses or dedications for third-party components.

## Standalone editor distribution

The following notices accompany the Windows editor download. The download contains Electron's runtime, the built renderer, production npm dependencies, bundled fonts, and the standalone local Lua debugger. It does not contain the native game-attachment executables.

| Component | Declared license | Upstream notice |
| --- | --- | --- |
| Electron | MIT | `node_modules/electron/LICENSE`; the distributed `LICENSE.electron.txt` |
| Chromium, Node.js and other Electron runtime components | Various | Electron's `LICENSES.chromium.html` (included in the Windows ZIP) |
| Codicons icon font (Microsoft Corporation, @vscode/codicons 0.0.46-51) | CC-BY-4.0 (font), MIT (code) | [Font license](assets/fonts/Codicons-LICENSE.txt), [code license](assets/fonts/Codicons-Code-LICENSE.txt); [upstream](https://github.com/microsoft/vscode-codicons). The unmodified Monaco font matches the published npm font bytes. |
| Monaco Editor | MIT | `node_modules/monaco-editor/LICENSE` and `ThirdPartyNotices.txt` (includes upstream component attributions) |
| DOMPurify | MPL-2.0 OR Apache-2.0 | `node_modules/dompurify/LICENSE` and `LICENSE-MPL` (both retained; Apache-2.0 option used for the standalone distribution) |
| Marked, VS Code diff, LuaParse | MIT | Their installed npm packages' license files |
| MCP SDK, Zod and transitive production dependencies | Various | Full upstream notices in the generated npm notice file below |
| Vite and bundled helpers | MIT and other upstream licenses | `node_modules/vite/LICENSE.md` |
| LuaJIT (includes Lua and other upstream code) | MIT and notices | [LuaJIT COPYRIGHT](native/payload/third_party/LuaJIT/COPYRIGHT) |
| Cascadia Mono | SIL Open Font License 1.1 | [License](assets/fonts/CascadiaMono-LICENSE.txt) |
| Fira Code | SIL Open Font License 1.1 | [License](assets/fonts/FiraCode-LICENSE.txt) |
| JetBrains Mono | SIL Open Font License 1.1 | [License](assets/fonts/JetBrainsMono-LICENSE.txt) |

- [npm runtime notices](docs/npm-runtime-notices.txt): full upstream license, copyright, and notice files for the editor's production dependencies and renderer libraries, including Monaco's third-party notice file.
- [npm dependency license inventory](docs/npm-dependency-licenses.md): resolved versions and declared licenses for all non-link entries in the npm lockfile, including build-only and platform-optional dependencies. Their upstream license files accompany the packages obtained through npm. The local `vendor/temp-cleanup` adapter is Catfood code under the root MIT license.
- `npm run notices:generate` regenerates these documents from the lockfile and installed packages; `npm run notices:check` checks for stale notices in CI.

The ZIP includes both Electron runtime notice files at the app root and Catfood's MIT text, npm notice and inventory files, LuaJIT copyright, and fonts' notice files under `resources/licenses/`. The paths above describe the source checkout; the copied notice files accompany the redistributed binaries.

## Native source notices

The native source inventory records pinned component versions and upstream source revisions. These libraries retain their upstream terms; they are not covered by the project's MIT license merely by being in this source tree.

| Component | Supplied license or dedication | Notice location |
| --- | --- | --- |
| LZ4 library | BSD-2-Clause | [Library license](native/payload/third_party/lz4/lib/LICENSE), [upstream license summary](native/payload/third_party/lz4/LICENSE) |
| Zstandard | Supplied BSD license; GPL alternative text retained | [BSD license](native/payload/third_party/zstd/LICENSE), [GPL text](native/payload/third_party/zstd/COPYING) |
| Mapper portions copied from earlier maintainer project | CC0 1.0 dedication retained | [CC0](native/mapper/licenses/CC0-1.0.txt) |

The maintainer reports the origin of the copied mapper portions; the exact revision and contributor history are **not verified**. Confirm rights for that material before redistributing it. This inventory does not certify the native source for publication or establish the safety of its runtime behavior.

## Snapshot mod build files

The legacy Forge snapshot mod and its build files retain the original MDK notices. Forge/Minecraft and other external dependencies fetched by the toolchain are not included in the standalone editor ZIP.

| Component | Notice location |
| --- | --- |
| Gradle wrapper 2.5 | [Apache license](forge-api/licenses/Gradle-LICENSE.txt), [notice](forge-api/licenses/Gradle-NOTICE.txt) |
| Forge Mod Loader and retained MCP notices | [License](forge-api/LICENSE-fml.txt), [credits](forge-api/CREDITS-fml.txt) |
| Minecraft Forge MDK | [Forge license](forge-api/MinecraftForge-License.txt), [credits](forge-api/MinecraftForge-Credits.txt) |
| Paulscode IBXM and SoundSystem CodecIBXM | [IBXM license](forge-api/Paulscode%20IBXM%20Library%20License.txt), [CodecIBXM license](forge-api/Paulscode%20SoundSystem%20CodecIBXM%20License.txt) |

See [native source inventory](docs/native-source-inventory.json) and [package lockfile](package-lock.json). Preserve the actual upstream notices and re-check component licenses whenever dependencies change.
