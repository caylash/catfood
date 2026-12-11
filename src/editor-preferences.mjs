import { normalizeHex } from './color-picker.mjs';
import { normalizeKeybinds } from './editor-shortcuts.mjs';

export const fontChoices = [
    'Cascadia Mono',
    'Consolas',
    'JetBrains Mono',
    'Fira Code',
    'Courier New',
];
export const accentChoices = ['slate', 'blue', 'sage', 'amber', 'violet'];
export const accentPalette = {
    slate: '#b7bdc2',
    blue: '#86a9d0',
    sage: '#93b69d',
    amber: '#c3a276',
    violet: '#aa9acb',
};
export const uiScaleChoices = [85, 90, 100, 110, 115, 125];
export const spacingChoices = [1, 2, 3, 4, 5, 6, 7, 8];

const MAX_CUSTOM_THEMES = 20;
const MAX_EDITOR_PLUGINS = 12;

export const clampMinimapWidth = (value) =>
    Math.max(55, Math.min(220, Math.round(Number(value) || 100)));

export const editorChoices = {
    lineNumbers: ['on', 'off', 'relative'],
    renderWhitespace: ['none', 'boundary', 'selection', 'trailing', 'all'],
    bracketGuides: ['active', 'on', 'off'],
    cursorStyle: ['line', 'block', 'underline', 'line-thin'],
    indentStyle: ['spaces', 'tabs'],
};

export const editorDefaults = {
    lineNumbers: 'on',
    renderWhitespace: 'none',
    bracketGuides: 'active',
    cursorStyle: 'line',
    indentStyle: 'spaces',
    formatOnSave: false,
    reduceAnimations: false,
    bracketColors: false,
    stickyScroll: true,
};

export function normalizeEditorPrefs(prefs) {
    for (const [key, fallback] of Object.entries(editorDefaults)) {
        const choices = editorChoices[key];
        const isValid = choices ? choices.includes(prefs[key]) : typeof prefs[key] === 'boolean';
        if (!isValid) prefs[key] = fallback;
    }
}

export const themeDefaults = {
    background: '#181818',
    foreground: '#d1d1d1',
    chrome: '#1b1b1b',
    sidebar: '#1d1d1d',
    accent: '#b7bdc2',
    muted: '#ababab',
    keyword: '#9cb5d2',
    string: '#b8c7a0',
    comment: '#777e80',
    number: '#c8a98c',
};

export function normalizeTheme(value) {
    return Object.fromEntries(
        Object.entries(themeDefaults).map(([key, fallback]) => [
            key,
            typeof value?.[key] === 'string' && /^#[0-9a-f]{6}$/i.test(value[key])
                ? value[key]
                : fallback,
        ]),
    );
}

export function normalizeThemeEntry(value) {
    if (
        !value ||
        typeof value.name !== 'string' ||
        !value.name.trim() ||
        value.name.length > 80 ||
        !value.colors ||
        typeof value.colors !== 'object' ||
        Array.isArray(value.colors)
    )
        throw Error('Provide a theme name and a colors object.');
    return { name: value.name.trim(), colors: normalizeTheme(value.colors) };
}

export function normalizePlugin(value) {
    if (
        !value ||
        typeof value.name !== 'string' ||
        !value.name.trim() ||
        value.name.length > 80 ||
        !Array.isArray(value.snippets) ||
        !value.snippets.length ||
        value.snippets.length > 40
    )
        throw Error('Provide a name and 1–40 snippets.');
    const snippets = value.snippets.map((s) => {
        if (
            typeof s?.label !== 'string' ||
            !s.label.trim() ||
            s.label.length > 80 ||
            typeof s.body !== 'string' ||
            !s.body.length ||
            s.body.length > 4000
        )
            throw Error('Each snippet needs a label and text body.');
        return {
            label: s.label.trim(),
            body: s.body,
            description: typeof s.description === 'string' ? s.description.slice(0, 160) : '',
        };
    });
    return { name: value.name.trim(), snippets, enabled: value.enabled !== false };
}

function normalizeCustomLibraries(prefs, createId) {
    const legacyColors = normalizeTheme(prefs.customColors);
    const themes = Array.isArray(prefs.customThemes) ? prefs.customThemes : [];
    prefs.customThemes = themes.slice(0, MAX_CUSTOM_THEMES).flatMap((theme) => {
        try {
            const id =
                typeof theme.id === 'string' && /^[\w-]{1,80}$/.test(theme.id)
                    ? theme.id
                    : createId();
            return [{ id, ...normalizeThemeEntry(theme) }];
        } catch {
            return [];
        }
    });
    const hasLegacyColors = Object.keys(themeDefaults).some(
        (key) => legacyColors[key] !== themeDefaults[key],
    );
    if (!prefs.customThemes.length && (prefs.customThemeEnabled || hasLegacyColors)) {
        const theme = { id: createId(), name: 'My theme', colors: legacyColors };
        prefs.customThemes.push(theme);
        if (prefs.customThemeEnabled) prefs.activeThemeId = theme.id;
    }
    delete prefs.customThemeEnabled;
    delete prefs.customColors;
    if (!prefs.customThemes.some((theme) => theme.id === prefs.activeThemeId))
        prefs.activeThemeId = null;
    const plugins = Array.isArray(prefs.editorPlugins) ? prefs.editorPlugins : [];
    prefs.editorPlugins = plugins.slice(0, MAX_EDITOR_PLUGINS).flatMap((plugin) => {
        try {
            return [normalizePlugin(plugin)];
        } catch {
            return [];
        }
    });
}

export function normalizeWorkspacePreferences(
    prefs,
    settingsSections,
    createId = () => crypto.randomUUID(),
) {
    normalizeEditorPrefs(prefs);
    normalizeCustomLibraries(prefs, createId);
    prefs.theme = prefs.theme === 'light' ? 'light' : 'dark';
    prefs.fontFamily = fontChoices.includes(prefs.fontFamily) ? prefs.fontFamily : fontChoices[0];
    prefs.fontSize = Math.max(11, Math.min(24, Number(prefs.fontSize) || 14));
    prefs.lineHeight = Math.max(18, Math.min(36, Number(prefs.lineHeight) || 22));
    prefs.customAccent = normalizeHex(prefs.customAccent) || '#8eaebf';
    if (prefs.accent === 'chroma') prefs.accent = 'custom';
    if (![...accentChoices, 'custom'].includes(prefs.accent)) prefs.accent = 'slate';
    if (!uiScaleChoices.includes(prefs.uiScale)) prefs.uiScale = 100;
    prefs.autosave = prefs.autosave !== false;
    prefs.closedTabRecovery = prefs.closedTabRecovery !== false;
    prefs.mcpEnabled = prefs.mcpEnabled === true;
    prefs.mcpShareDiagnostics = prefs.mcpShareDiagnostics !== false;
    prefs.mcpShareSource = prefs.mcpShareSource === true;
    prefs.mcpAllowProposals = prefs.mcpAllowProposals === true && prefs.mcpShareSource;
    if (!settingsSections.includes(prefs.settingsSection)) prefs.settingsSection = 'appearance';
    prefs.keybinds = normalizeKeybinds(prefs.keybinds);
    prefs.minimapWidth = clampMinimapWidth(prefs.minimapWidth);
    const panelOrder = prefs.panelOrder;
    if (
        !Array.isArray(panelOrder) ||
        panelOrder.length !== 2 ||
        !panelOrder.includes('console') ||
        !panelOrder.includes('problems')
    ) {
        prefs.panelOrder = ['console', 'problems'];
    }
    if (!spacingChoices.includes(prefs.tabSize)) prefs.tabSize = 4;
    if (!prefs.editorPresentation) {
        prefs.minimap = true;
        prefs.editorPresentation = 1;
    }
    prefs.explorerVisible ??= true;
    prefs.panelHeight ??= 170;
}
