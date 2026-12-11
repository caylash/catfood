# Packaging dependencies

The packaging overrides in `package.json` use tar 8.1.7, node-gyp 13.2.0, ASAR 4.3.4, glob 14.0.9 for modern glob callers, and minimatch 11.0.12 for callers on version 7 or later. Older minimatch callers retain their original API.

Node.js 24.20.x is used for CI. Node 24 is required for the overridden dependency APIs.

Tar 8 uses an async input API for streamed extraction. Node-gyp must be upgraded with tar; overriding tar alone breaks node-gyp's older stream calls.

`npm run test:packaging` verifies archive creation, file and streamed extraction, builder file filters, and a Windows directory build of a separate fixture application. It does not build the Catfood executable, sign artifacts, compile native addons, or validate macOS installers.

The old `glob@7` cleanup chain has been removed. `temp`'s `rimraf` dependency is overridden with the local `vendor/temp-cleanup` package, installed under the `rimraf` development dependency name. The override uses `$rimraf` so npm resolves that package consistently from the lockfile. Include `vendor/temp-cleanup` when cloning or copying this project.

The adapter implements only the callback and synchronous literal-path deletion calls used by `temp`, using Node's `fs.rm` and `fs.rmSync`. It does not expand globs. Tests exercise the installer dependency's cleanup calls, missing files, literal glob characters and directory links.

`npm run audit:dependencies` fails on any reported severity. No advisory is suppressed. Audit results describe known npm advisories at the time of the check, not a security guarantee.
