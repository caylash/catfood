# Catfood native mapper

This Windows x64 helper embeds `catfood.dll` as a Windows resource and maps it into an explicitly selected Java process. Catfood's payload statically links a pinned LuaJIT source copy.

Build and run the isolated test:

```powershell
cmake -S native/mapper -B native/mapper/build -A x64
cmake --build native/mapper/build --config Release
ctest --test-dir native/mapper/build -C Release --output-on-failure
```

The mapper test maps an inert DLL into its own process. The end-to-end payload test starts a temporary Java process:

```powershell
node native/payload/tests/pipe-test.cjs
```

To attach manually, run `native/mapper/build/Release/catfood-mapper.exe --pid <Minecraft Java PID>`. Its session key is printed once to stdout. `--dll <path>` overrides the embedded DLL for development. The mapper refuses a second mapping while its named pipe is active unless `--replace` is supplied. Replacement consumes the existing 32-byte session key from binary stdin, authenticates API 8 retirement, and waits for both old threads to exit before mapping. Keys are not placed in command-line arguments. It prints `CATFOOD_RETIRED <pid>` only after retirement is confirmed, followed by the new session line if mapping succeeds.

The payload exports writable `catfood_image_base`, `catfood_owned_imports[64]`, and `catfood_session_key[32]`. The mapper temporarily links the image into the target loader list for CRT startup, then unlinks it. Runtime retirement releases script states, JNI references, worker TLS blocks, and both runtime threads, but retains the mapped image, unwind registration, allocated TLS slot, and owned imports until Java exits. Physical unmapping is not implemented.

## Source style

The local `.clang-format` defines C and header formatting, including fixtures. Use four-space indentation and expand control flow onto separate lines. Comments should explain binary offsets, encoded instructions, ownership constraints, or behavior that names alone cannot explain. Keep debugging history in issues or commit messages.

The source-only [formatting workflow](../../.github/workflows/native-source-style.yml) checks C, headers, Python helpers, and CMake on pushes and pull requests. It does not build or execute the mapper. Install the pinned formatters with Python 3.11 or newer, from this directory:

```powershell
python -m pip install -r requirements-format.txt
```

Formatting was checked with clang-format 23.1.5. From this directory, run:

```powershell
$sources = Get-ChildItem -Path *.c,*.h,tests/*.c
clang-format --dry-run --Werror $sources.FullName
```

The two Python helpers use Black 26.12.0 with a 100-column limit. The CMake file uses cmake-format 0.6.13 with four-space indentation:

```powershell
python -m black --check --line-length 100 embed_loader_worker.py tests/ordinal_forward.py
python -m cmakelang.format --check --line-width 100 --tab-size 4 CMakeLists.txt
```

These formatters are development tools, not runtime dependencies.

## Before publication

The root [release checklist](../../docs/release-checklist.md) tracks editor and native-source checks. Native notice locations are recorded in [third-party notices](../../THIRD_PARTY_NOTICES.md); the mapper still needs its own publication review:

- Confirm the contributor history and original revision, if available, for files carried over from the maintainer's earlier project. Their CC0 dedication is retained in [licenses/CC0-1.0.txt](licenses/CC0-1.0.txt).
- Retain the root MIT license for Catfood's own code and the individual component licenses. Review the [native source inventory](../../docs/native-source-inventory.json) for unresolved origin evidence.
- Publish source and build inputs without local build directories, generated worker bytes, session keys, or private artifacts.
- Record build and test results for the exact source revision selected for release.

### Open validation and documentation gaps

- The cleanup has passed formatting and static comparison checks. It has not been compiled or runtime-tested during this cleanup, and existing build outputs do not validate the edited sources.
- The editor CI does not build or test the native mapper. The formatting workflow adds source checks only.
- The payload build still contains a fixed Visual Studio installation path and version-specific JDK fallback paths. A clean build on another machine has not been verified.
- The [source contracts](../../docs/native-source-contracts.md) now describe buffer ownership, unsupported concurrency, error-state lifetime, and validation limits. These notes have not been runtime-verified.
- Numeric diagnostics and implementation-specific offsets still need an inventory of their meanings and supported platform assumptions.
- The local publication-candidate file scan now includes the native sources. Gitleaks 8.30.1 reports no remaining findings with the reviewed root configuration. Exceptions cover the documented public TLS fixture and two exact upstream xxHash expressions; an unexpected private-key path was still detected. Repository ignore rules define the candidate set, and the default directory scan does not expand archives or prove the absence of encoded credentials.
- A Git history secret scan and hosted CI remain deferred until the publication repository is prepared. The current local source copy has no Git history.

Formatting checks do not establish runtime correctness or release readiness.
