# Security

## Editor trust boundaries

- The desktop renderer uses Electron context isolation and sandboxing, with Node integration disabled. Privileged IPC is restricted to the application's top-level editor page.
- External navigation, pop-up windows and embedded web content are blocked. Browser permissions are denied except sanitized clipboard writes from the trusted editor page.
- The local Lua debugger runs inside a Windows AppContainer with no declared capabilities. A Job Object limits committed memory to 128 MiB, CPU time to 10 seconds, and active processes to one. Dynamic executable code is blocked. Only the protocol pipes are inherited.
- Workspace ownership records are validated before use. Invalid identities, digests, paths and duplicate filenames are rejected.
- Editor imports, snapshot loading and MCP records use a bounded file reader with file identity and change checks. These checks reduce accidental races; they do not constitute OS-enforced filesystem isolation.
- File imports have a 2 MiB per-file and 16 MiB per-batch limit. Local Lua debugging also has a cooperative 32 MiB heap check and execution/output limits. These are resource safeguards, not hard operating-system quotas.
- The MCP review bridge only returns explicitly shared data, validates document revisions, and requires a matching current document before accepting an edit proposal. Failed refreshes attempt to clear older sharing records.

The standalone debugger fails closed if its sandbox launcher is unavailable or the child policy cannot be verified. Its executable and trusted helpers are staged with read/execute access for the container. Windows may still grant access to AppContainer storage and other resources explicitly made available to AppContainers. The implementation is defense in depth, not a guarantee against vulnerabilities in Windows or LuaJIT.

The editor checks do not establish the security of native components or game-connected execution.

## Verification

```sh
npm run luajit:build
npm run sandbox:build
npm run sandbox:test
npm run debug:test
npm run test:editor
npm run verify:editor-build
npm run audit:dependencies
node launch.cjs --smoke-test
```

The editor CI workflow also scans Git history for secrets. It builds an optional unsigned standalone editor ZIP; a published GitHub release receives the ZIP and SHA-256 checksum only after the configured checks pass.
