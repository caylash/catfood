# Release checklist

The source and reproducible build instructions are the primary distribution; the unsigned Windows x64 standalone editor is an optional convenience. No signing service or signing credentials are required.

## Source

- [x] Choose MIT for Catfood's original code and retain the root license.
- [x] Retain upstream component licenses, npm license inventory and editor runtime notice texts.
- [ ] Confirm rights and original provenance of the carried-over mapper files before publishing those sources; see [native inventory](native-source-inventory.json). Do not assume unresolved portions are MIT.
- [ ] Review the exact source tree selected for publication. Exclude generated builds, local toolchains/caches, configuration, credentials, the private `examples/` tree, and the unrelated `native/badlion-quick/` project. Retain only necessary product source, notices, build inputs, and test infrastructure.
- [ ] Confirm `git ls-files -- examples native/badlion-quick scripts/format-examples.mjs` prints nothing. The editor workflow rejects tracked files under these local-only paths.
- [ ] Run hosted CI, including dependency audit and Git history secret scanning, on the intended publication repository.

## Standalone editor

On 2026-12-11, a clean editor source copy without the private examples or unrelated project passed a fresh lockfile install, the full editor release gate (52 editor tests, six packaging tests, matching renderer checksums, sandbox and debugger integration and UI smoke tests), npm audit with zero advisories, and the unsigned Windows ZIP build and packaged UI smoke test. Hosted CI has not yet been run.

From a clean Windows checkout with the prerequisites in [README](../README.md):

```powershell
npm ci --ignore-scripts --no-audit
node node_modules/electron/install.js
npm run test:editor
npm run build
npm run package:editor:win
npm run verify:editor-package
```

- [ ] Check that formatting, notices, editor tests, matching production build checksums, sandbox and debugger integration tests, UI smoke test and packaging fixture tests pass for the selected revision.
- [ ] Verify the actual package: Electron runtime notices, upstream licenses, standalone debugger, ZIP contents, and packaged UI smoke test.
- [ ] Confirm the GitHub Actions run is successful and the ZIP/checksum come from the same revision as the release source.

GitHub Actions uploads the ZIP and checksum as a workflow artifact after the Windows editor checks pass. Publishing a GitHub release triggers CI against its tag; the release job attaches the two files after editor tests, dependency audit and secret scan pass. Source publication and choosing the release tag remain explicit maintainer actions.

The ZIP is unsigned. SHA-256 is an integrity check, not a code signature or proof of publisher identity. It does not imply that different Windows toolchain builds produce identical executable bytes.

## Native source

Native source formatting, source contracts and pinned upstream inventory checks are separate from the editor release. The standalone editor workflow does not build, package or exercise the native game-attachment programs. Their runtime validation, portability and contributor provenance remain separate unresolved items.

See [source contracts](native-source-contracts.md), [source inventory](native-source-inventory.json), and [third-party notices](../THIRD_PARTY_NOTICES.md).
