const MAX_BINDING_LENGTH = 45;

export const shortcutDefinitions = [
    ['newLua', 'New Lua tab', 'Ctrl+N'],
    ['newJson', 'New JSON tab', 'Ctrl+Shift+N'],
    ['nextTab', 'Next tab', 'Ctrl+Tab'],
    ['previousTab', 'Previous tab', 'Ctrl+Shift+Tab'],
    ['closeTab', 'Close active tab', 'Ctrl+W'],
    ['reopenTab', 'Reopen closed tab', 'Ctrl+Shift+T'],
    ['save', 'Save document', 'Ctrl+S'],
    ['rename', 'Rename file or folder', 'F2'],
    ['quickOpen', 'Search files', 'Ctrl+K'],
    ['openFiles', 'Open files', 'Ctrl+O'],
    ['workspaceSearch', 'Find in saved files', 'Ctrl+Shift+F'],
    ['goToLine', 'Go to line', 'Ctrl+G'],
    ['goToDefinition', 'Go to definition', 'F12'],
    ['suggest', 'Trigger suggestions', 'Ctrl+Space'],
    ['toggleSidebar', 'Toggle sidebar', 'Ctrl+B'],
    ['commandPalette', 'Command palette', 'Ctrl+Shift+P'],
    ['outline', 'Go to symbol', 'Ctrl+Shift+O'],
    ['format', 'Format document', 'Alt+Shift+F'],
    ['renameSymbol', 'Rename symbol', 'Ctrl+Shift+R'],
    ['history', 'Local file history', 'Ctrl+Alt+H'],
    ['references', 'Find all references', 'Shift+F12'],
    ['selectNext', 'Select next occurrence', 'Ctrl+D'],
    ['selectAllOccurrences', 'Select all occurrences', 'Ctrl+Shift+L'],
];
export const defaultKeybinds = Object.fromEntries(
    shortcutDefinitions.map(([id, , binding]) => [id, binding]),
);

export function normalizeKeybinds(savedBindings) {
    const bindings = {};
    const usedBindings = new Set();
    for (const [id] of shortcutDefinitions) {
        const binding = savedBindings?.[id];
        if (typeof binding === 'string' && binding.length <= MAX_BINDING_LENGTH) {
            bindings[id] = binding;
            if (binding) usedBindings.add(binding);
        }
    }
    for (const [id, , fallback] of shortcutDefinitions) {
        if (!(id in bindings)) {
            bindings[id] = usedBindings.has(fallback) ? '' : fallback;
            usedBindings.add(bindings[id]);
        }
    }
    return bindings;
}

export function shortcutFromEvent(event) {
    if (
        event.metaKey ||
        ['Control', 'Shift', 'Alt', 'Meta', 'Dead', 'Process', 'Unidentified', 'Escape'].includes(
            event.key,
        )
    )
        return null;
    const raw = event.key,
        base =
            raw === ' '
                ? 'Space'
                : raw === '+'
                  ? 'Plus'
                  : raw.length === 1
                    ? raw.toUpperCase()
                    : raw;
    if (!event.ctrlKey && !event.altKey && !/^F(?:[1-9]|1[0-2])$/.test(base)) return null;
    if ((event.altKey && base === 'F4') || (event.ctrlKey && event.altKey && base === 'Delete'))
        return null;
    return [
        event.ctrlKey ? 'Ctrl' : '',
        event.altKey ? 'Alt' : '',
        event.shiftKey ? 'Shift' : '',
        base,
    ]
        .filter(Boolean)
        .join('+');
}
