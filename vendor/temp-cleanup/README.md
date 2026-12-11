# Temporary-file cleanup

This local package replaces only `temp`'s `rimraf` dependency. It maps the callback and synchronous cleanup calls used by `temp@0.9.4` to Node's `fs.rm` and `fs.rmSync`, including `maxBusyTries` retry counts.

Paths are literal. This adapter does not implement glob expansion, the rimraf CLI, or the rest of rimraf's options. Keep the override scoped to `temp`.
