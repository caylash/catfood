# Contributing

## Editor development

Follow the [build prerequisites and installation commands](README.md#build-from-source). The editor build does not require a running game.

```sh
npm run format:editor:check
npm run notices:check
npm run build
```

Run `npm run format:editor` to format the maintained editor modules and their tests. Run `npm run notices:generate` after dependency updates.

The standalone Windows debugger requires its sandbox launcher. Build it with `npm run sandbox:build` and build the pinned standalone LuaJIT worker with `npm run luajit:build`. For the optional Windows ZIP, run `npm run package:editor:win` followed by `npm run verify:editor-package`.

## Code layout

| Path | Responsibility |
| --- | --- |
| `src/main.js` | Renderer, user interaction and application state |
| `src/editor-tools.mjs` | Lua and JSON editing operations |
| `src/editor-shortcuts.mjs` | Shortcut defaults and keyboard event normalization |
| `src/editor-tabs.mjs` | Tab ordering, navigation, names, and recovery |
| `src/editor-console.mjs` | Console log retention, filters, and clipboard text |
| `src/editor-view-state.mjs` | Saved viewport and folding state |
| `src/editor-layout.mjs` | Layout sizing and animation timing |
| `src/workspace-tree.mjs` | File explorer indexing, ordering and paths |
| `src/workspace-search.mjs` | File and content search |
| `src/editor-preferences.mjs` | Editor settings validation |
| `src/color-literals.mjs`, `src/color-picker.mjs` | Colors in the editor |
| `src/style.css` | Renderer styles |
| `app/workspace.cjs` | Local file persistence and history |
| `scripts/` | Code quality and build integrity checks |

## Changes

- Keep UI event handling separate from pure functions that can be tested without Electron.
- Prefer descriptive names, small functions and explicit inputs over shared mutable state.
- Comment only unexplained constants and genuinely non-obvious functions or constraints. Use clear names instead of comments that restate code; do not explain standard algorithms. Preserve required license notices.
- Keep loop nesting at two levels or fewer, including inline collection iterator callbacks. Run `npm run check:editor:loops` to check this rule.
- Keep user-facing errors short and specific. Include the failed operation or limit; add an action only when necessary.
- Follow `.editorconfig` and the editor formatting check.
- Preserve input validation and file ownership checks. Add regression tests when fixing bugs.
- Keep unrelated changes out of a contribution.
