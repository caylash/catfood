import * as monaco from 'monaco-editor/editor.js';
import 'monaco-editor/features/register.all.js';
import 'monaco-editor/base/common/codiconsLibrary.js';
import { getCodiconFontCharacters } from 'monaco-editor/base/common/codiconsUtil.js';
import {
    conf as luaConfig,
    language as luaLanguage,
} from 'monaco-editor/languages/definitions/lua/lua.js';
import { jsonDefaults } from 'monaco-editor/language/json/monaco.contribution.js';
import JsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import luaparse from 'luaparse';
import { analyzeLua, registerLuaIntelligence } from './lua-intelligence.mjs';
import { formatLua, formatJson, renameLocal, findReferences } from './editor-tools.mjs';
import { registerColorLiterals, parseColorLiteral, formatColorLiteral } from './color-literals.mjs';
import { memoryGuard, memoryGuardChoices, profilingPanel } from './script-profiling.mjs';
import { luaErrorLine } from './runtime-output.mjs';
import {
    editorChoices,
    editorDefaults,
    normalizeEditorPrefs,
    normalizeWorkspacePreferences,
    themeDefaults,
    normalizeThemeEntry,
    normalizePlugin,
    fontChoices,
    accentChoices,
    accentPalette,
    uiScaleChoices,
    spacingChoices,
    clampMinimapWidth,
} from './editor-preferences.mjs';
import { normalizeHex, parsePickerHex, hexToHsv, hsvToHex } from './color-picker.mjs';
import { shortcutDefinitions, defaultKeybinds, shortcutFromEvent } from './editor-shortcuts.mjs';
import {
    createExplorerIndex,
    createFolderIndex,
    treeOrderKey,
    ensureFolderPath,
    canMoveFolder as canMoveFolderInTree,
    reorderIds as reordered,
} from './workspace-tree.mjs';
import { searchFileNames, searchSavedFiles } from './workspace-search.mjs';
import {
    sidebarMaximum,
    clampSidebarWidth as clampSidebarWidthForWindow,
    clampDockHeight,
    calculateMinimapSizing,
    interpolate,
    animateFrames,
    SIDEBAR_MIN_WIDTH,
    SIDEBAR_COLLAPSED_WIDTH,
    DOCK_COLLAPSED_HEIGHT,
    DOCK_DEFAULT_HEIGHT,
    RESIZE_KEY_STEP,
    LAYOUT_ANIMATION_MS,
    SECTION_ANIMATION_MS,
} from './editor-layout.mjs';
import {
    appendConsoleLog,
    filterConsoleLogs,
    sameConsoleEntries,
    formatConsoleText,
} from './editor-console.mjs';
import {
    FOLDING_CONTRIBUTION as foldingContribution,
    snapshotEditorView,
    restoreEditorViewport,
    pruneEditorViews,
} from './editor-view-state.mjs';
import {
    isJsonDocument as isJson,
    normalizeTabState,
    orderPinnedTabs,
    partitionTabs,
    nextUntitledName as findUntitledName,
    hasOpenNameConflict,
    recordClosedTabs,
    takeRecentClosedTab,
    nextTabId,
} from './editor-tabs.mjs';
import './style.css';
import tinMark from '../assets/catfood-tin.svg?raw';

self.MonacoEnvironment = {
    getWorker: (_, label) => (label === 'json' ? new JsonWorker() : new EditorWorker()),
};
jsonDefaults.setDiagnosticsOptions({
    ...jsonDefaults.diagnosticsOptions,
    allowComments: false,
    enableSchemaRequest: false,
    schemas: [],
});
jsonDefaults.setModeConfiguration({
    ...jsonDefaults.modeConfiguration,
    diagnostics: false,
    colors: false,
});
monaco.languages.register({ id: 'lua', extensions: ['.lua'], aliases: ['Lua'] });
const luaIndentIncrease =
    /^(?!\s*--)(?:.*\b(?:then|do|repeat|else)|.*\bfunction\b[^()]*\([^)]*\)|.*[({\[])\s*(?:--[^\r\n]*)?$/;
monaco.languages.setLanguageConfiguration('lua', {
    ...luaConfig,
    indentationRules: {
        increaseIndentPattern: luaIndentIncrease,
        decreaseIndentPattern: /^\s*(?:end\b|until\b|else\b|elseif\b|[})\]])/,
    },
});
monaco.languages.setMonarchTokensProvider('lua', luaLanguage);
const luaIntelligence = registerLuaIntelligence(monaco);
const colorLiterals = registerColorLiterals(monaco);
const luaSnippets = [
    ['if', 'if ${1:condition} then\n\t$0\nend', 'If statement'],
    ['ifelse', 'if ${1:condition} then\n\t${2}\nelse\n\t$0\nend', 'If / else statement'],
    ['function', 'function ${1:name}(${2:args})\n\t$0\nend', 'Function'],
    ['local function', 'local function ${1:name}(${2:args})\n\t$0\nend', 'Local function'],
    ['for', 'for ${1:i} = ${2:1}, ${3:n} do\n\t$0\nend', 'Numeric for loop'],
    [
        'forin',
        'for ${1:key}, ${2:value} in ${3:pairs}(${4:items}) do\n\t$0\nend',
        'Generic for loop',
    ],
    ['while', 'while ${1:condition} do\n\t$0\nend', 'While loop'],
    ['repeat', 'repeat\n\t$0\nuntil ${1:condition}', 'Repeat until loop'],
];
monaco.languages.registerCompletionItemProvider('lua', {
    provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const prefix = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
        if (/[.:]$/.test(prefix)) return { suggestions: [] };
        const range = new monaco.Range(
            position.lineNumber,
            word.startColumn,
            position.lineNumber,
            word.endColumn,
        );
        const custom = customLibrariesEnabled
            ? state.prefs.editorPlugins
                  .filter((plugin) => plugin.enabled)
                  .flatMap((plugin) =>
                      plugin.snippets.map((s) => [s.label, s.body, s.description || plugin.name]),
                  )
            : [];
        return {
            suggestions: [...luaSnippets, ...custom].map(([label, insertText, detail]) => ({
                label,
                insertText,
                detail,
                range,
                kind: monaco.languages.CompletionItemKind.Snippet,
                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            })),
        };
    },
});
const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
    String(value).replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const iconNames = {
    appearance: 'color-mode',
    keyboard: 'keyboard',
    connection: 'plug',
    themes: 'symbol-color',
    plugins: 'extensions',
    undo: 'discard',
    redo: 'redo',
    cut: 'screen-cut',
    paste: 'clippy',
    selectAll: 'list-selection',
    play: 'play',
    back: 'arrow-left',
    folderOpen: 'folder-opened',
    closeAll: 'close-all',
    windowMin: 'chrome-minimize',
    windowMax: 'chrome-maximize',
    windowRestore: 'chrome-restore',
    windowClose: 'chrome-close',
    clock: 'history',
    home: 'home',
    pin: 'pinned',
    folderPlus: 'new-folder',
    code: 'code',
    files: 'files',
    config: 'json',
    settings: 'gear',
    file: 'file-code',
    folder: 'folder',
    plus: 'add',
    search: 'search',
    check: 'check',
    save: 'save',
    chevron: 'chevron-right',
    down: 'chevron-down',
    close: 'close',
    terminal: 'terminal',
    info: 'info',
    warning: 'warning',
    grid: 'list-flat',
    rename: 'edit',
    trash: 'trash',
    copy: 'copy',
    reload: 'refresh',
    panel: 'chevron-down',
    panelUp: 'chevron-up',
};
const glyphs = getCodiconFontCharacters();
const icon = (name, extra = '') =>
    '<i class="ui-icon' +
    (extra ? ' ' + extra : '') +
    '" aria-hidden="true">&#' +
    glyphs[iconNames[name]] +
    ';</i>';
const fileIcon = (item) => (isJson(item) ? icon('config', 'json-file-icon') : icon('file'));
const mark = tinMark.trim();
const preferenceRow = (id, label, description, control) =>
    `<div class="setting-row"><div><strong>${label}</strong><p>${description}</p></div>${control}</div>`;
const preferenceToggle = (id, label, description) =>
    preferenceRow(
        id,
        label,
        description,
        `<label class="switch"><input id="${id}" type="checkbox" aria-label="${label}"><span></span></label>`,
    );
const preferenceSelect = (id, label, description, choices) =>
    preferenceRow(
        id,
        label,
        description,
        `<select id="${id}" aria-label="${label}">${choices.map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}</select>`,
    );
const defaultSource = `-- A local Minecraft build material planner
local materials = {
    { name = "Stone", count = 128 },
    { name = "Oak planks", count = 64 },
    { name = "Glass", count = 24 },
}

local function stacks(count)
    return math.ceil(count / 64)
end

for _, material in ipairs(materials) do
    local total = stacks(material.count)
    print(string.format("%s: %d stacks", material.name, total))
end
`;
const seed = () => ({
    scripts: [
        {
            id: 'build-plan',
            name: 'build-plan.lua',
            content: defaultSource,
            dirty: false,
            updated: Date.now(),
        },
        {
            id: 'notes',
            name: 'notes.lua',
            content: '-- Workspace notes\n\nlocal notes = {}\n\nreturn notes\n',
            dirty: false,
            updated: Date.now(),
        },
    ],
    tabs: ['build-plan'],
    active: 'build-plan',
    prefs: { fontSize: 14, wordWrap: false, minimap: true },
    configs: {},
});
function loadState() {
    try {
        const value = JSON.parse(localStorage.getItem('catfood-workspace-v1'));
        if (value?.scripts?.length && value.tabs && value.prefs && value.configs) return value;
    } catch {}
    return seed();
}
const customLibrariesEnabled = false;
const settingsSections = [
    'appearance',
    'editor',
    'workspace',
    'keybinds',
    ...(customLibrariesEnabled ? ['themes', 'plugins'] : []),
    'mcp',
];
let state = loadState();
normalizeWorkspacePreferences(state.prefs, settingsSections);
state.prefs.scriptMemoryMb = memoryGuard(state.prefs.scriptMemoryMb);
const rootDataset = document.documentElement.dataset;
rootDataset.reducedMotion = String(state.prefs.reduceAnimations);
rootDataset.accent = state.prefs.accent;
rootDataset.theme = state.prefs.theme;
Object.assign(state, normalizeTabState(state));
state.scripts.forEach((s) => {
    s.temporary ??= /^untitled-\d+\.(?:lua|json)$/i.test(s.name);
});
state.autoruns ??= [];
state.autoruns = state.autoruns.map((a) => ({
    scriptId: a.scriptId,
    conditions: { version: a.conditions?.version || '', client: a.conditions?.client || '' },
}));
state.autorunsExpanded ??= true;
state.folders ??= [];
state.explorerOrder ??= {};
state.configDrafts ??= {};
state.rootExpanded ??= true;
state.recent ??= [];
state.editorViews = pruneEditorViews(state.editorViews, state.scripts);
let selectedFolder = null;
let nameTask = null;
let route = 'editor';
let lastWorkspaceRoute = 'editor';
let panel = 'console';
let consoleFilter = 'all';
let collapsed = false;
let panelAngle = 0;
let sidebarAngle = state.prefs.explorerVisible ? 180 : 0;
const layoutMotions = new Set();
let logs = [];
let runtimeAttached = false;
let runtimeBusy = false;
let runtimeApiVersion = 0;
const runningScripts = new Map();
let problems = [];
const scriptProfiles = new Map();
let profileRenderedAt = 0,
    profileRenderedDocument = null;
const checks = new Map();
const pending = new Map();
const movingFiles = new Set();
const fileOperations = new Set(),
    reloadingIds = new Set(),
    externalChanges = new Map(),
    dismissedExternalChanges = new Map();
const models = new Map();
const persist = () => {
    try {
        localStorage.setItem('catfood-workspace-v1', JSON.stringify(state));
        return true;
    } catch {
        return false;
    }
};
const script = () => state.scripts.find((s) => s.id === state.active) || state.scripts[0];
const navigation = [
    ['home', 'home', 'Home'],
    ['editor', 'folder', 'Editor'],
    ['settings', 'settings', 'Settings'],
];

$('#app').innerHTML = `
<header class="titlebar">
    <button class="brand" id="theme-toggle" aria-label="Toggle light and dark theme">${mark}</button><div class="title-fill"></div><button class="window-title" id="open-docs" aria-label="Open Catfood documentation">Catfood</button>
    <button class="title-gear" id="settings-open" aria-label="Settings" aria-pressed="false">${icon('settings')}</button>
    <div class="window-controls">
        <button class="window-control" id="window-minimize" aria-label="Minimize">${icon('windowMin')}</button>
        <button class="window-control" id="window-maximize" aria-label="Maximize">${icon('windowMax')}</button>
        <button class="window-control danger" id="window-close" aria-label="Close">${icon('windowClose')}</button>
    </div>
</header>
<div class="app-layout">
    <aside class="sidebar" id="explorer">
<button class="icon-button sidebar-toggle" id="sidebar-toggle" aria-label="Toggle explorer" aria-expanded="true">${icon('chevron')}</button>
        <div class="explorer-tree"><div class="tree-heading"><button id="root-toggle" class="tree-root" aria-label="Toggle scripts tree">${icon('down')}<span>Scripts</span></button><div class="tree-tools"><button class="icon-button" id="add-script" aria-label="New script">${icon('plus')}</button><button class="icon-button" id="add-folder" aria-label="New folder">${icon('folderPlus')}</button></div></div>
        <div id="scripts-body" class="section-body"><div id="file-list" class="file-list"></div></div>
        <div class="tree-heading autorun-heading"><button id="autorun-toggle" class="tree-root" aria-label="Toggle Autoruns">${icon('down')}<span>Autoruns</span></button><div class="tree-tools"><button class="icon-button" id="add-autorun" aria-label="Add Autorun entry">${icon('plus')}</button></div></div>
        <div id="autoruns-body" class="section-body"><div id="autorun-inline" class="autorun-inline" hidden><div class="autorun-inline-top"><span>Conditions</span><button id="autorun-close" class="icon-button" aria-label="Cancel editing">${icon('close')}</button></div><select id="autorun-script" aria-label="Saved script"></select><input id="autorun-version" placeholder="Minecraft version (any)" maxlength="60" aria-label="Minecraft version"/><input id="autorun-client" placeholder="Client (any)" maxlength="60" aria-label="Client"/><div class="autorun-inline-footer"><small class="autorun-note">Review only</small><button id="autorun-save" class="button secondary">${icon('check')}Save</button></div><p id="autorun-error" class="error-text" role="status"></p></div>
        <div id="autorun-list" class="autorun-list"></div></div></div>
        <div id="sidebar-resize" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" tabindex="0"></div>
    </aside>
    <main class="main-area" id="main-area">
        <div class="tab-bar">
            <button class="home-tab" id="home-tab" data-route="home">${icon('home')}<span>Home</span>${icon('pin')}</button>
            <div id="tabs" class="tabs"></div>
            <button class="icon-button new-tab" id="new-tab" aria-label="New script">${icon('plus')}</button><div class="tab-spacer"></div><button class="execute-button" id="stop-script" hidden>Stop</button><button class="execute-button" id="execute-script" disabled aria-label="Execute (no runtime connected)">${icon('play')}<span>Execute</span></button>
        </div>
        <div class="view-stack" id="view-stack">
            <section id="home-view" class="page-view home-view" hidden><div class="home-content"><div class="home-heading"><div><h2>Workspace</h2><p id="home-summary"></p></div><div class="home-actions"><button id="home-open" class="button secondary">${icon('folderOpen')}Open file</button><button id="home-new" class="button secondary">${icon('plus')}New script</button></div></div><div class="recent-heading"><h3>Recent scripts</h3><span>Last edited</span></div><div id="recent-list" class="recent-list"></div></div></section>
            <section id="editor-view" class="editor-view"><div id="external-change" class="external-change" hidden><span id="external-change-label"></span><button id="external-reload" class="button secondary">Reload</button><button id="external-dismiss" aria-label="Dismiss external change">${icon('close')}</button></div><div id="code-editor" aria-label="Code editor"></div>
                <div id="editor-find" role="search" aria-label="Find in document" hidden>
                    <div class="editor-find-row"><button id="editor-find-toggle" class="icon-button" aria-label="Toggle replace" aria-expanded="false">${icon('chevron')}</button><div class="editor-find-field">${icon('search')}<input id="editor-find-input" type="text" placeholder="Find" aria-label="Find text" autocomplete="off" spellcheck="false"></div><button class="find-option" data-find-option="matchCase" aria-label="Match case" aria-pressed="false">Aa</button><button class="find-option" data-find-option="wholeWord" aria-label="Match whole word" aria-pressed="false">ab</button><button class="find-option" data-find-option="isRegex" aria-label="Regular expression" aria-pressed="false">.*</button><span id="editor-find-count" role="status"></span><button class="icon-button" id="editor-find-prev" aria-label="Previous match">${icon('panelUp')}</button><button class="icon-button" id="editor-find-next" aria-label="Next match">${icon('panel')}</button><button class="icon-button" id="editor-find-close" aria-label="Close find">${icon('close')}</button></div>
                    <div id="editor-find-replace" class="editor-find-row" hidden><div class="editor-find-field"><input id="editor-replace-input" type="text" placeholder="Replace with" aria-label="Replacement text" autocomplete="off" spellcheck="false"></div><button class="button secondary" id="editor-replace-one">Replace</button><button class="button secondary" id="editor-replace-all">All</button></div>
                </div>
            </section>

        </div>
        <div id="panel-resize" class="panel-resize" role="separator" aria-orientation="horizontal" title="Resize bottom panel"></div>
        <section class="panel" id="output-panel">
            <div class="panel-header"><div class="panel-tabs" id="panel-tabs"></div><div class="console-tools" id="console-tools"><select id="console-filter" aria-label="Filter console"><option value="all">All output</option><option value="error">Errors</option><option value="info">Messages</option><option value="success">Success</option></select><button class="icon-button" id="console-copy" aria-label="Copy visible output">${icon('copy')}</button><button class="icon-button" id="console-clear" aria-label="Clear console">${icon('trash')}</button></div><button class="panel-tab" id="stop-all-scripts" hidden>Stop all scripts</button><button class="icon-button" id="collapse-panel" aria-label="Toggle bottom panel">${icon('panel')}</button></div>
            <div id="panel-body" class="panel-content"></div>
        </section>
    </main>
</div>
<footer class="workspace-footer"><div class="status-left">${icon('code')}<span id="status-document">build-plan.lua</span><button id="mcp-status-button" hidden>MCP</button></div><span id="save-status" class="status-center" role="status">Saved</span><div class="status-right"><button id="footer-problems" aria-description="Show Problems - Local Lua and JSON syntax checks">${icon('warning')} 0 problems</button><div class="cursor-control"><button id="cursor" aria-expanded="false" aria-controls="goto-line" aria-description="Go to line (Ctrl+G)">Ln 1, Col 1</button><form id="goto-line" aria-label="Go to line" hidden><input id="goto-position" type="text" aria-label="Line or line:column" aria-describedby="goto-error" placeholder="Line:Col" autocomplete="off" spellcheck="false" maxlength="30"><span id="goto-error" role="status"></span></form></div><div class="spacing-control"><button id="spaces" aria-expanded="false" aria-controls="spaces-form" aria-description="Indentation width (1-8 spaces)">Spaces: 4</button><form id="spaces-form" aria-label="Indentation width" hidden><input id="spacing-value" type="text" inputmode="numeric" aria-label="Indentation width, 1 to 8 spaces" autocomplete="off" maxlength="1"><span id="spacing-error" role="status"></span></form></div><button id="attachment-status" type="button" title="Attach to Minecraft 1.8.9 Lunar or OneClient" role="status">Not attached</button><button id="reload-runtime" type="button" hidden aria-label="Reload game runtime" title="Stop running scripts and reload Catfood in Minecraft">${icon('reload')}</button></div></footer>
<section id="settings-view" class="settings-page" hidden>
                <div class="settings-shell" role="dialog" aria-modal="true" aria-labelledby="settings-title">
                    <div class="settings-heading"><h2 id="settings-title">Settings</h2><button id="settings-back" class="settings-back" aria-label="Close settings">${icon('close')}</button></div>
                    <nav class="settings-nav" aria-label="Settings sections">
                        <button data-settings-section="appearance">${icon('appearance')}<span>Appearance</span></button><button data-settings-section="editor">${icon('code')}<span>Editor</span></button><button data-settings-section="workspace">${icon('folder')}<span>Workspace</span></button><button data-settings-section="keybinds">${icon('keyboard')}<span>Keybinds</span></button>${customLibrariesEnabled ? `<button data-settings-section="themes">${icon('themes')}<span>Custom themes</span></button><button data-settings-section="plugins">${icon('plugins')}<span>Custom plugins</span></button>` : ''}<button data-settings-section="mcp">${icon('connection')}<span>MCP</span></button>
                    </nav>
                    <div class="settings-content">
                    <h3 id="settings-section-title">Appearance</h3>
                    <div class="settings-group" id="settings-appearance">
                        <h4>Interface</h4>
                        <div class="setting-row"><div><strong>Theme</strong><p>Workspace and editor appearance.</p></div><select id="theme-mode" aria-label="Theme"><option value="dark">Dark</option><option value="light">Light</option></select></div>
                        <div class="setting-row"><div><strong>Accent color</strong><p>Active tabs, focus and selection indicators.</p></div><div id="accent-options" class="accent-options" aria-label="Accent color"><button data-accent-choice="slate" aria-label="Slate"></button><button data-accent-choice="blue" aria-label="Blue"></button><button data-accent-choice="sage" aria-label="Sage"></button><button data-accent-choice="amber" aria-label="Amber"></button><button data-accent-choice="violet" aria-label="Violet"></button><button id="custom-accent" class="custom-accent" aria-label="Custom accent color">${icon('plus')}</button></div></div>
                        <div class="setting-row"><div><strong>UI scale</strong><p>Scale the entire Catfood window.</p></div><select id="ui-scale" aria-label="UI scale"><option value="85">85%</option><option value="90">90%</option><option value="100">100%</option><option value="110">110%</option><option value="115">115%</option><option value="125">125%</option></select></div>
                        ${preferenceToggle('reduceAnimations', 'Reduce animations', 'Minimize motion throughout the editor and menus.')}
                    </div>
                    <div class="settings-group" id="settings-editor" hidden>
                        <h4>Typography</h4>
                        <div class="setting-row"><div><strong>Font</strong><p>Typeface for source code.</p></div><select id="font-family" aria-label="Editor font"><option>Cascadia Mono</option><option>Consolas</option><option>JetBrains Mono</option><option>Fira Code</option><option>Courier New</option></select></div>
                        <div class="setting-row"><div><strong>Font size</strong><p>Code editor text size.</p></div><input id="font-size" aria-label="Font size" type="number" min="11" max="24" step="1"></div>
                        <div class="setting-row"><div><strong>Line height</strong><p>Vertical space between lines.</p></div><input id="line-height" aria-label="Line height" type="number" min="18" max="36" step="1"></div>
                        <h4>Layout</h4>
                        ${preferenceSelect(
                            'indentStyle',
                            'Indent using',
                            'Choose spaces or tab characters.',
                            [
                                ['spaces', 'Spaces'],
                                ['tabs', 'Tabs'],
                            ],
                        )}
                        <div class="setting-row"><div><strong>Indentation width</strong><p>Columns per indentation level.</p></div><select id="indentation-size" aria-label="Indentation width">${spacingChoices.map((width) => `<option value="${width}">${width}</option>`).join('')}</select></div>
                        <div class="setting-row"><div><strong>Word wrap</strong><p>Wrap long lines in the editor.</p></div><label class="switch"><input id="word-wrap" type="checkbox" aria-label="Word wrap"><span></span></label></div>
                        ${preferenceSelect(
                            'lineNumbers',
                            'Line numbers',
                            'Choose how line numbers are displayed.',
                            [
                                ['on', 'On'],
                                ['off', 'Off'],
                                ['relative', 'Relative'],
                            ],
                        )}
                        ${preferenceSelect(
                            'renderWhitespace',
                            'Render whitespace',
                            'Show invisible spaces and tabs.',
                            [
                                ['none', 'None'],
                                ['boundary', 'Boundary'],
                                ['selection', 'Selection'],
                                ['trailing', 'Trailing'],
                                ['all', 'All'],
                            ],
                        )}
                        ${preferenceSelect(
                            'cursorStyle',
                            'Cursor style',
                            'Choose the shape of the text cursor.',
                            [
                                ['line', 'Line'],
                                ['block', 'Block'],
                                ['underline', 'Underline'],
                                ['line-thin', 'Thin line'],
                            ],
                        )}
                        <div class="setting-row"><div><strong>Minimap</strong><p>Show the code overview.</p></div><label class="switch"><input id="minimap" type="checkbox" aria-label="Minimap"><span></span></label></div>
                        <div class="setting-row"><div><strong>Minimap width</strong><p>Preferred overview width in pixels.</p></div><input id="minimap-width" aria-label="Minimap width" type="number" min="55" max="220" step="5"></div>
                        <h4>Code editing</h4>
                        ${preferenceSelect(
                            'bracketGuides',
                            'Bracket pair guides',
                            'Show guides between matching brackets.',
                            [
                                ['active', 'Active pair'],
                                ['on', 'All pairs'],
                                ['off', 'Off'],
                            ],
                        )}
                        ${preferenceToggle('bracketColors', 'Bracket pair colors', 'Color matching bracket pairs.')}
                        ${preferenceToggle('stickyScroll', 'Sticky scroll', 'Keep enclosing code visible while scrolling.')}
                        ${preferenceToggle('formatOnSave', 'Format on save', 'Format before a manual save; autosave remains unchanged.')}
                    </div>
                    <div class="settings-group" id="settings-workspace" hidden>
                        <h4>Script execution</h4>
                        <div class="setting-row"><div><strong>Memory guard</strong><p id="memory-guard-help">Cap each Minecraft script's Lua memory. Applies on its next run.</p></div><select id="script-memory-guard" aria-label="Script memory guard" aria-describedby="memory-guard-help">${memoryGuardChoices.map((value) => `<option value="${value}">${value} MiB${value === 8 ? ' (default)' : ''}</option>`).join('')}</select></div>
                        <p class="settings-note">The guard covers Lua allocations; image, network and packet buffers have separate limits. Changing the guard requires runtime API 63.</p>
                        <h4>Files and recovery</h4>
                        <div class="setting-row"><div><strong>Autosave</strong><p>Save named files after editing. Drafts are always retained.</p></div><label class="switch"><input id="auto-save" type="checkbox" aria-label="Autosave"><span></span></label></div>
                        <div class="setting-row"><div><strong>Scripts folder</strong><p id="workspace-location">Catfood/scripts</p></div><button class="button secondary" id="open-workspace">${icon('folderOpen')}Open folder</button></div>
                        <div class="setting-row"><div><strong>Closed-tab recovery</strong><p>Remember closed documents so they can be reopened.</p></div><label class="switch"><input id="closed-tab-recovery" type="checkbox" aria-label="Closed-tab recovery"><span></span></label></div>
                    </div>
                    <div class="settings-group" id="settings-keybinds" hidden>
                        <div class="keybind-header"><div><strong>Keyboard shortcuts</strong><p>Click a shortcut to assign a new key combination.</p></div><button class="button secondary" id="reset-keybinds">Reset defaults</button></div>
                        <div id="keybind-list"></div><p id="keybind-note" role="status"></p>
                    </div>
                    <div class="settings-group" id="settings-themes" hidden>
                        <div class="library-toolbar"><p>Manage your saved editor themes.</p><div><button class="button secondary" id="theme-import">${icon('folderOpen')}Import</button><button class="button secondary" id="theme-create">${icon('plus')}New theme</button></div></div>
                        <input id="theme-file" type="file" accept=".json,application/json" hidden>
                        <div id="theme-list" class="settings-library"></div>
                        <div id="theme-editor" hidden>
                            <div class="library-toolbar"><strong>Edit theme</strong><button id="theme-editor-close" class="icon-button" aria-label="Close theme editor">${icon('close')}</button></div>
                            <input id="theme-name" class="settings-text" maxlength="80" aria-label="Theme name" placeholder="Theme name">
                            <div class="theme-palette">${Object.keys(themeDefaults)
                                .map(
                                    (key) =>
                                        `<button class="theme-color" data-theme-color="${key}" aria-label="Change ${key} color"><i></i><span>${key[0].toUpperCase() + key.slice(1)}<small></small></span></button>`,
                                )
                                .join('')}</div>
                            <div class="settings-actions"><button class="button secondary" id="theme-export">Export theme</button><button class="button secondary" id="reset-custom-theme">Reset palette</button></div>
                        </div>
                        <p id="theme-note" class="settings-note" role="status"></p>
                    </div>
                    <div class="settings-group" id="settings-plugins" hidden>
                        <div class="library-toolbar"><p>Manage local editor snippet packs.</p><button class="button secondary" id="plugin-import">${icon('plus')}Install from file</button></div>
                        <input id="plugin-file" type="file" accept=".json,application/json" hidden>
                        <div id="plugin-list" class="settings-library"></div>
                        <p class="settings-note">Snippet packs add text completions to the editor; they do not execute code.</p><button class="button secondary" id="plugin-template">Download example pack</button>
                        <p id="plugin-note" class="settings-note" role="status"></p>
                    </div>
                    <div class="settings-group" id="settings-mcp" hidden>
                        <div class="setting-row"><div><strong>Enable MCP</strong><p>Allow an MCP-compatible assistant to read approved editor context.</p></div><label class="switch"><input id="mcp-enable" type="checkbox" aria-label="Enable MCP bridge"><span></span></label></div>
                        <div class="setting-row"><div><strong>Share Problems</strong><p>Share current static syntax diagnostics.</p></div><label class="switch"><input id="mcp-diagnostics" type="checkbox" aria-label="Share diagnostics"><span></span></label></div>
                        <div class="setting-row"><div><strong>Share active source</strong><p>Share the selected document text while the bridge is enabled.</p></div><label class="switch"><input id="mcp-source" type="checkbox" aria-label="Share active source"><span></span></label></div>
                        <div class="setting-row"><div><strong>Allow edit proposals</strong><p>Review and approve suggested changes before applying them.</p></div><label class="switch"><input id="mcp-proposals" type="checkbox" aria-label="Allow edit proposals"><span></span></label></div>
                        <div class="setting-row"><div><strong>Connection</strong><p>MCP over stdio</p></div><button class="button secondary" id="mcp-copy-config">Copy config</button></div>
                        <section id="mcp-review" class="mcp-review" hidden>
                            <div class="mcp-heading"><strong id="mcp-proposal-name">Proposed edit</strong><span>Review required</span></div>
                            <p id="mcp-proposal-summary"></p><div class="mcp-diff"><div><label>Current</label><pre id="mcp-before"></pre></div><div><label>Proposed</label><pre id="mcp-after"></pre></div></div>
                            <div class="mcp-actions"><span id="mcp-review-note" role="status"></span><button id="mcp-dismiss" class="button secondary">Dismiss</button><button id="mcp-apply" class="button primary">Apply edit</button></div>
                        </section>
                    </div>
                    </div>
                </div>
            </section>
<div id="custom-color-picker" role="dialog" aria-label="Color picker" hidden>
    <div id="color-square" tabindex="0" aria-label="Saturation and brightness, use arrow keys"><i></i></div>
    <input id="color-hue" type="range" min="0" max="359" step="1" aria-label="Hue">
    <input id="color-alpha" type="range" min="0" max="255" step="1" aria-label="Opacity" hidden>
    <div class="picker-value"><span id="picker-swatch"></span><input id="color-hex" maxlength="7" spellcheck="false" aria-label="Hex color"><button id="color-apply" class="icon-button" aria-label="Apply color">${icon('check')}</button></div>
</div>
<div class="modal-backdrop" id="search-modal" hidden><section class="search-modal" role="dialog" aria-modal="true" aria-label="Search scripts"><div class="search-input">${icon('search')}<input id="search-input" placeholder="Search your scripts..." autocomplete="off"/><kbd>Esc</kbd></div><div class="search-results" id="search-results"></div></section></div>
<div class="modal-backdrop" id="rename-modal" hidden><section class="search-modal rename-modal" role="dialog" aria-modal="true" aria-label="Name editor"><div class="rename-body"><h2 id="rename-title">Rename script</h2><label for="rename-input" id="rename-label">File name</label><input id="rename-input" maxlength="100" autocomplete="off"/><p id="rename-error" class="error-text" role="status"></p><div class="rename-actions"><button id="rename-cancel" class="button secondary">Cancel</button><button id="rename-confirm" class="button primary">Rename</button></div></div></section></div>
<div id="tree-menu" class="context-menu" role="menu" hidden></div><div id="editor-menu" class="context-menu" role="menu" aria-label="Editor context menu" hidden></div><div id="themed-select-menu" class="context-menu select-menu" role="listbox" hidden></div><form id="inline-rename" hidden><input id="inline-name-input" type="text" maxlength="100" autocomplete="off" spellcheck="false" aria-label="Rename" aria-describedby="inline-rename-error"><span id="inline-rename-error" role="status"></span></form>`;

monaco.editor.defineTheme('catfood-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
        { token: 'comment', foreground: '777E80' },
        { token: 'keyword', foreground: '9CB5D2' },
        { token: 'string', foreground: 'B8C7A0' },
        { token: 'string.key.json', foreground: '9CB5D2' },
        { token: 'number', foreground: 'C8A98C' },
        { token: 'delimiter', foreground: 'B2B2B2' },
        { token: 'delimiter.bracket', foreground: 'B2B2B2' },
        { token: 'delimiter.array', foreground: 'B2B2B2' },
        { token: 'delimiter.parenthesis', foreground: 'B2B2B2' },
        { token: 'identifier', foreground: 'D6D6D6' },
    ],
    colors: {
        'editor.background': '#181818',
        'editor.foreground': '#D6D6D6',
        'editorLineNumber.foreground': '#737373',
        'editorLineNumber.activeForeground': '#BEBEBE',
        'editor.lineHighlightBackground': '#202020',
        'editor.selectionBackground': '#3B4A5D88',
        'editorCursor.foreground': '#D1D1D1',
        'editorIndentGuide.background1': '#353535',
        'editorIndentGuide.activeBackground1': '#555555',
        'editorWhitespace.foreground': '#3F3F3F',
        'editorGutter.background': '#181818',
        'editorWidget.background': '#252525',
        'editorWidget.border': '#3B3B3B',
        'editorHoverWidget.background': '#252525',
        'editorHoverWidget.border': '#3B3B3B',
        'editorSuggestWidget.background': '#252525',
        'scrollbarSlider.background': '#55555545',
        'editorBracketHighlight.foreground1': '#B2B2B2',
        'editorBracketHighlight.foreground2': '#B2B2B2',
        'editorBracketHighlight.foreground3': '#B2B2B2',
        'editorBracketHighlight.foreground4': '#B2B2B2',
        'editorBracketHighlight.foreground5': '#B2B2B2',
        'editorBracketHighlight.foreground6': '#B2B2B2',
        'minimap.background': '#1C1C1C',
        'minimap.selectionHighlight': '#526176',
        'minimapSlider.background': '#55555530',
        'minimapSlider.hoverBackground': '#60606060',
        'editorBracketPairGuide.activeBackground1': '#7A828A',
        'editorBracketPairGuide.activeBackground2': '#7A828A',
        'editorBracketPairGuide.activeBackground3': '#7A828A',
        'editorStickyScroll.background': '#1B1B1B',
    },
});
monaco.editor.defineTheme('catfood-light', {
    base: 'vs',
    inherit: true,
    rules: [
        { token: 'comment', foreground: '737A7D' },
        { token: 'keyword', foreground: '506D96' },
        { token: 'string', foreground: '536E3B' },
        { token: 'string.key.json', foreground: '506D96' },
        { token: 'number', foreground: '966443' },
        { token: 'delimiter', foreground: '646464' },
        { token: 'delimiter.bracket', foreground: '646464' },
        { token: 'delimiter.array', foreground: '646464' },
        { token: 'delimiter.parenthesis', foreground: '646464' },
        { token: 'identifier', foreground: '363636' },
    ],
    colors: {
        'editor.background': '#FAFAFA',
        'editor.foreground': '#363636',
        'editorLineNumber.foreground': '#888888',
        'editorLineNumber.activeForeground': '#444444',
        'editor.lineHighlightBackground': '#EFEFF0',
        'editor.selectionBackground': '#A5BEDA88',
        'editorCursor.foreground': '#303030',
        'editorIndentGuide.background1': '#DCDCDD',
        'editorIndentGuide.activeBackground1': '#A9AFB4',
        'editorWhitespace.foreground': '#D6D6D6',
        'editorGutter.background': '#FAFAFA',
        'editorWidget.background': '#F4F4F4',
        'editorWidget.border': '#D0D0D0',
        'editorHoverWidget.background': '#F4F4F4',
        'editorHoverWidget.border': '#D0D0D0',
        'editorSuggestWidget.background': '#F4F4F4',
        'scrollbarSlider.background': '#92929235',
        'scrollbarSlider.hoverBackground': '#92929260',
        'editorBracketHighlight.foreground1': '#646464',
        'editorBracketHighlight.foreground2': '#646464',
        'editorBracketHighlight.foreground3': '#646464',
        'editorBracketHighlight.foreground4': '#646464',
        'editorBracketHighlight.foreground5': '#646464',
        'editorBracketHighlight.foreground6': '#646464',
        'minimap.background': '#F0F0F0',
        'minimap.selectionHighlight': '#A1B4C7',
        'minimapSlider.background': '#93939325',
        'minimapSlider.hoverBackground': '#93939350',
        'editorBracketPairGuide.activeBackground1': '#8C969E',
        'editorBracketPairGuide.activeBackground2': '#8C969E',
        'editorBracketPairGuide.activeBackground3': '#8C969E',
        'editorStickyScroll.background': '#F1F1F1',
    },
});
function activeCustomTheme() {
    return customLibrariesEnabled
        ? state.prefs.customThemes.find((theme) => theme.id === state.prefs.activeThemeId) || null
        : null;
}
function themeName() {
    const p = state.prefs,
        root = document.documentElement,
        active = activeCustomTheme(),
        c = active?.colors || themeDefaults;
    const blend = (color, amount) => `color-mix(in srgb, ${c.background}, ${color} ${amount}%)`;
    const variables = {
        editor: c.background,
        chrome: c.chrome,
        sidebar: c.sidebar,
        panel: c.chrome,
        surface: blend(c.foreground, 6),
        input: c.background,
        text: c.foreground,
        muted: c.muted,
        quiet: c.muted,
        accent: c.accent,
        focus: c.accent,
        hover: blend(c.foreground, 10),
        selected: blend(c.accent, 18),
        line: blend(c.foreground, 12),
        'line-strong': blend(c.foreground, 24),
        'brand-mark': c.foreground,
    };
    for (const [key, value] of Object.entries(variables))
        active ? root.style.setProperty('--' + key, value) : root.style.removeProperty('--' + key);
    if (!active) {
        if (p.accent === 'custom') {
            root.style.setProperty('--accent', p.customAccent);
            root.style.setProperty('--focus', p.customAccent);
        }
        return 'catfood-' + p.theme;
    }
    monaco.editor.defineTheme('catfood-custom', {
        base: p.theme === 'light' ? 'vs' : 'vs-dark',
        inherit: true,
        rules: [
            ...['keyword', 'string', 'comment', 'number'].map((token) => ({
                token,
                foreground: c[token].slice(1),
            })),
        ],
        colors: {
            'editor.background': c.background,
            'editor.foreground': c.foreground,
            'editorLineNumber.foreground': c.muted,
            'editorCursor.foreground': c.accent,
            'editor.selectionBackground': c.accent + '55',
            'editor.lineHighlightBackground': c.foreground + '12',
            'editorWidget.background': c.chrome,
            'editorSuggestWidget.background': c.chrome,
            'editorSuggestWidget.foreground': c.foreground,
            'minimap.background': c.background,
            'editorStickyScroll.background': c.chrome,
        },
    });
    return 'catfood-custom';
}
function extraEditorOptions() {
    const p = state.prefs;
    return {
        lineNumbers: p.lineNumbers,
        renderWhitespace: p.renderWhitespace,
        cursorStyle: p.cursorStyle,
        insertSpaces: p.indentStyle === 'spaces',
        guides: {
            indentation: true,
            highlightActiveIndentation: true,
            bracketPairs: p.bracketGuides === 'active' ? 'active' : p.bracketGuides === 'on',
            bracketPairsHorizontal: false,
        },
        bracketPairColorization: { enabled: p.bracketColors },
        stickyScroll: { enabled: p.stickyScroll, maxLineCount: 3 },
    };
}
function minimapSizing(desiredWidth) {
    return calculateMinimapSizing(
        desiredWidth,
        $('#code-editor').clientWidth,
        innerWidth,
        window.devicePixelRatio,
        state.prefs.fontSize,
    );
}
const bundledFonts = Promise.allSettled(
    ['Cascadia Mono', 'JetBrains Mono', 'Fira Code'].map((font) =>
        document.fonts.load(`400 14px "${font}"`),
    ),
);
const editor = monaco.editor.create($('#code-editor'), {
    theme: themeName(),
    automaticLayout: true,
    contextmenu: false,
    find: { addExtraSpaceOnTop: false },
    model: null,
    fontFamily: state.prefs.fontFamily + ', Consolas, monospace',
    fontWeight: '400',
    fontSize: state.prefs.fontSize,
    lineHeight: state.prefs.lineHeight,
    tabSize: state.prefs.tabSize,
    insertSpaces: true,
    autoIndent: 'full',
    autoIndentOnPaste: true,
    detectIndentation: false,
    tabCompletion: 'on',
    snippetSuggestions: 'top',
    wordBasedSuggestions: 'off',
    multiCursorModifier: 'ctrlCmd',
    colorDecorators: true,
    defaultColorDecorators: 'never',
    colorDecoratorsActivatedOn: 'click',
    parameterHints: { enabled: true },
    quickSuggestions: { other: true, comments: false, strings: false },
    autoClosingBrackets: 'languageDefined',
    autoClosingQuotes: 'languageDefined',
    wordWrap: state.prefs.wordWrap ? 'on' : 'off',
    minimap: {
        enabled: state.prefs.minimap,
        renderCharacters: true,
        ...minimapSizing(state.prefs.minimapWidth),
        showSlider: 'mouseover',
        size: 'proportional',
    },
    scrollBeyondLastLine: false,
    renderLineHighlight: 'all',
    overviewRulerLanes: 1,
    folding: true,
    foldingStrategy: 'indentation',
    showFoldingControls: 'always',
    glyphMargin: false,
    padding: { top: 13, bottom: 15 },
    lineNumbersMinChars: 3,
    guides: {
        indentation: true,
        highlightActiveIndentation: true,
        bracketPairs: 'active',
        bracketPairsHorizontal: false,
    },
    scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
    stickyScroll: { enabled: true, maxLineCount: 3 },
    bracketPairColorization: { enabled: false },
    matchBrackets: 'always',
    ...extraEditorOptions(),
});
void bundledFonts.then(() => {
    monaco.editor.remeasureFonts();
    editor.layout();
});
let displayedDocumentId = null,
    viewTransition = false,
    viewSaveTimer = null;
const VIEW_SAVE_DELAY_MS = 200;
function captureEditorView() {
    clearTimeout(viewSaveTimer);
    viewSaveTimer = null;
    if (viewTransition || route !== 'editor' || !displayedDocumentId) return;
    if (!state.scripts.some((item) => item.id === displayedDocumentId)) return;
    const view = snapshotEditorView(editor.saveViewState());
    if (!view) return;
    if (JSON.stringify(state.editorViews[displayedDocumentId]) !== JSON.stringify(view)) {
        state.editorViews[displayedDocumentId] = view;
        persist();
    }
}
function scheduleEditorView() {
    if (viewTransition || route !== 'editor' || !displayedDocumentId) return;
    clearTimeout(viewSaveTimer);
    viewSaveTimer = setTimeout(captureEditorView, VIEW_SAVE_DELAY_MS);
}
function restoreEditorView(id) {
    const view = restoreEditorViewport(state.editorViews[id]);
    if (view) editor.restoreViewState(view);
}
editor.onDidScrollChange((event) => {
    if (event.scrollTopChanged || event.scrollLeftChanged) scheduleEditorView();
});
editor.onDidChangeHiddenAreas(scheduleEditorView);
window.addEventListener('beforeunload', captureEditorView);
const minimapGrip = document.createElement('div');
minimapGrip.id = 'minimap-resize';
minimapGrip.setAttribute('role', 'separator');
minimapGrip.setAttribute('aria-orientation', 'vertical');
minimapGrip.setAttribute('aria-label', 'Resize minimap');
minimapGrip.setAttribute('aria-valuemin', '55');
minimapGrip.setAttribute('aria-valuemax', '220');
minimapGrip.tabIndex = 0;
$('#code-editor').append(minimapGrip);
function syncMinimapGrip(layout = editor.getLayoutInfo()) {
    const info = layout.minimap;
    $('#editor-view').style.setProperty('--find-right', info.minimapWidth + 9 + 'px');
    minimapGrip.hidden = !state.prefs.minimap || info.minimapWidth <= 0;
    minimapGrip.style.left = info.minimapLeft - 3 + 'px';
    minimapGrip.setAttribute('aria-valuenow', String(Math.round(info.minimapWidth)));
}
function setMinimapWidth(width, save = false) {
    const desired = clampMinimapWidth(width);
    if (desired !== state.prefs.minimapWidth) {
        state.prefs.minimapWidth = desired;
        editor.updateOptions({ minimap: minimapSizing(desired) });
        syncMinimapGrip();
    }
    $('#minimap-width').value = String(state.prefs.minimapWidth);
    if (save) persist();
}
let minimapDrag = null,
    minimapFrame = null;
function finishMinimapDrag() {
    if (!minimapDrag) return;
    cancelUiFrame(minimapFrame);
    minimapFrame = null;
    setMinimapWidth(minimapDrag.desired, true);
    minimapDrag = null;
    minimapGrip.classList.remove('dragging');
}
minimapGrip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || minimapGrip.hidden) return;
    const width = editor.getLayoutInfo().minimap.minimapWidth;
    minimapDrag = { x: event.clientX, width, desired: width };
    minimapGrip.setPointerCapture(event.pointerId);
    minimapGrip.classList.add('dragging');
    event.preventDefault();
    event.stopPropagation();
});
minimapGrip.addEventListener('pointermove', (event) => {
    if (!minimapDrag) return;
    minimapDrag.desired = clampMinimapWidth(minimapDrag.width + minimapDrag.x - event.clientX);
    if (!minimapFrame)
        minimapFrame = queueUiFrame(() => {
            minimapFrame = null;
            if (minimapDrag) setMinimapWidth(minimapDrag.desired);
        });
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    minimapGrip.addEventListener(name, finishMinimapDrag);
minimapGrip.addEventListener('dblclick', () => setMinimapWidth(100, true));
minimapGrip.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const current = editor.getLayoutInfo().minimap.minimapWidth;
    setMinimapWidth(
        event.key === 'Home'
            ? 55
            : event.key === 'End'
              ? 220
              : current + (event.key === 'ArrowLeft' ? 10 : -10),
        true,
    );
});
editor.onDidLayoutChange(syncMinimapGrip);
syncMinimapGrip();
// Lua closing keywords do not all trigger Monaco's bracket-based dedentation.
editor.onDidType(() => {
    const model = editor.getModel(),
        position = editor.getPosition();
    if (!model || model.getLanguageId() !== 'lua' || !position || position.lineNumber < 2) return;
    const line = model.getLineContent(position.lineNumber),
        match = line.match(/^([ \t]+)(?:end|else|elseif|until)\s*$/);
    if (!match || position.column !== model.getLineMaxColumn(position.lineNumber)) return;
    const indentSize = model.getOptions().indentSize || 4;
    const width = (text) =>
        [...text].reduce((n, c) => (c === '\t' ? n + indentSize - (n % indentSize) : n + 1), 0);
    let previous = '';
    for (let n = position.lineNumber - 1; n >= Math.max(1, position.lineNumber - 100); n--) {
        const candidate = model.getLineContent(n);
        if (candidate.trim() && !/^\s*--/.test(candidate)) {
            previous = candidate;
            break;
        }
    }
    if (!previous) return;
    const previousIndent = width(previous.match(/^[ \t]*/)[0]);
    const target = Math.max(
        0,
        previousIndent + (luaIndentIncrease.test(previous) ? indentSize : 0) - indentSize,
    );
    if (width(match[1]) <= target) return;
    const replacement = ' '.repeat(target),
        column = position.column - match[1].length + replacement.length;
    editor.executeEdits(
        'lua-auto-indent',
        [
            {
                range: new monaco.Range(
                    position.lineNumber,
                    1,
                    position.lineNumber,
                    match[1].length + 1,
                ),
                text: replacement,
            },
        ],
        [new monaco.Selection(position.lineNumber, column, position.lineNumber, column)],
    );
});

const foldCarets =
    '.codicon-folding-expanded,.codicon-folding-collapsed,.codicon-folding-manual-expanded,.codicon-folding-manual-collapsed';
const isFolded = (element) =>
    element.classList.contains('codicon-folding-collapsed') ||
    element.classList.contains('codicon-folding-manual-collapsed');
const reduceMotion = () =>
    state.prefs.reduceAnimations || matchMedia('(prefers-reduced-motion: reduce)').matches;
function animatePopup(element) {
    for (const animation of element.getAnimations()) animation.cancel();
    if (!reduceMotion())
        element.animate(
            [
                { opacity: 0.65, transform: 'translateY(-3px)' },
                { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 120, easing: 'cubic-bezier(.2,.7,.3,1)' },
        );
}
const uiTooltip = document.createElement('div');
uiTooltip.id = 'ui-tooltip';
uiTooltip.setAttribute('role', 'tooltip');
uiTooltip.hidden = true;
$('#app').append(uiTooltip);
let tooltipOwner = null,
    tooltipText = '',
    tooltipTimer = null;
function closeUiTooltip() {
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
    uiTooltip.hidden = true;
    if (tooltipOwner?.isConnected && !tooltipOwner.hasAttribute('title'))
        tooltipOwner.setAttribute('title', tooltipText);
    tooltipOwner = null;
    tooltipText = '';
}
document.addEventListener('pointerover', (event) => {
    if (
        event.pointerType === 'touch' ||
        !(event.target instanceof Element) ||
        tooltipOwner?.contains(event.target)
    )
        return;
    closeUiTooltip();
    const owner = event.target.closest('[title]'),
        value = owner?.getAttribute('title');
    if (!value) return;
    if (owner.closest('button')) {
        if (!owner.hasAttribute('aria-description')) owner.setAttribute('aria-description', value);
        owner.removeAttribute('title');
        return;
    }
    tooltipOwner = owner;
    tooltipText = value;
    owner.removeAttribute('title');
    tooltipTimer = setTimeout(() => {
        if (!owner.isConnected) {
            closeUiTooltip();
            return;
        }
        uiTooltip.textContent = tooltipText;
        uiTooltip.hidden = false;
        const rect = owner.getBoundingClientRect();
        uiTooltip.style.left =
            Math.max(
                5,
                Math.min(
                    innerWidth - uiTooltip.offsetWidth - 5,
                    rect.left + (rect.width - uiTooltip.offsetWidth) / 2,
                ),
            ) + 'px';
        uiTooltip.style.top =
            (rect.bottom + uiTooltip.offsetHeight + 7 < innerHeight
                ? rect.bottom + 5
                : Math.max(5, rect.top - uiTooltip.offsetHeight - 5)) + 'px';
        animatePopup(uiTooltip);
    }, 400);
});
document.addEventListener('pointerout', (event) => {
    if (
        tooltipOwner &&
        (!(event.relatedTarget instanceof Node) || !tooltipOwner.contains(event.relatedTarget))
    )
        closeUiTooltip();
});
document.addEventListener('pointerdown', closeUiTooltip, true);
document.addEventListener('wheel', closeUiTooltip, true);
window.addEventListener('blur', closeUiTooltip);
window.addEventListener('resize', closeUiTooltip);
let caretFoldPending = false;
function captureFoldLines() {
    const positions = new Map();
    for (const line of $('#code-editor').querySelectorAll('.view-lines .view-line')) {
        const text = line.textContent;
        if (positions.has(text)) positions.set(text, null);
        else positions.set(text, line.getBoundingClientRect().top);
    }
    return positions;
}
function animateFoldCode(before) {
    if (reduceMotion()) return;
    const view = $('#code-editor .view-lines');
    if (!view) return;
    let moved = false;
    if (before) {
        for (const line of view.querySelectorAll('.view-line')) {
            const previous = before.get(line.textContent);
            if (typeof previous !== 'number') continue;
            const delta = Math.max(-8, Math.min(8, previous - line.getBoundingClientRect().top));
            if (Math.abs(delta) < 1) continue;
            line.animate(
                [
                    { translate: '0 ' + delta + 'px', opacity: 0.96 },
                    { translate: '0 0px', opacity: 1 },
                ],
                { duration: 15, easing: 'ease-out' },
            );
            moved = true;
        }
    }
    if (!moved)
        view.animate([{ opacity: 0.94 }, { opacity: 1 }], { duration: 15, easing: 'ease-out' });
}
function animateFoldCaret(previous) {
    if (reduceMotion()) return;
    const top = previous.getBoundingClientRect().top,
        wasFolded = isFolded(previous),
        before = captureFoldLines();
    caretFoldPending = true;
    let frames = 0;
    function findChanged() {
        const next = [...$('#code-editor').querySelectorAll(foldCarets)].find(
            (el) =>
                Math.abs(el.getBoundingClientRect().top - top) < 3 && isFolded(el) !== wasFolded,
        );
        if (next) {
            next.animate(
                [
                    { transform: 'rotate(' + (wasFolded ? -90 : 90) + 'deg)' },
                    { transform: 'rotate(0deg)' },
                ],
                { duration: 230, easing: 'cubic-bezier(.2,.7,.3,1)' },
            );
            animateFoldCode(before);
            caretFoldPending = false;
            return;
        }
        if (++frames < 16) queueUiFrame(findChanged);
        else caretFoldPending = false;
    }
    queueUiFrame(findChanged);
}
$('#code-editor').addEventListener(
    'mouseup',
    (event) => {
        const caret = event.target.closest(foldCarets);
        if (caret && event.button === 0) animateFoldCaret(caret);
    },
    true,
);
editor.onDidChangeHiddenAreas(() => {
    if (!caretFoldPending && route === 'editor' && !reduceMotion())
        queueUiFrame(() => animateFoldCode(null));
});

function modelFor(item) {
    if (!models.has(item.id)) {
        const model = monaco.editor.createModel(
            item.content,
            isJson(item) ? 'json' : 'lua',
            monaco.Uri.parse(`inmemory://catfood/${item.id}.${isJson(item) ? 'json' : 'lua'}`),
        );
        model.updateOptions({
            tabSize: state.prefs.tabSize,
            indentSize: state.prefs.tabSize,
            insertSpaces: state.prefs.indentStyle === 'spaces',
        });
        model.onDidChangeContent(() => {
            item.content = model.getValue();
            if (reloadingIds.has(item.id)) return;
            const firstEdit = !item.dirty;
            item.dirty = true;
            item.updated = Date.now();
            if (item.configFor) state.configDrafts[item.configFor] = item.content;
            persist();
            scheduleDraft(item);
            if (firstEdit) {
                renderFiles();
                renderTabs();
            }
            updateSaveStatus();
        });
        models.set(item.id, model);
    }
    return models.get(item.id);
}
function folderPath(id) {
    return createFolderIndex(state.folders).path(id);
}
function expandAncestors(id) {
    ensureSectionExpanded('scripts');
    for (const folder of createFolderIndex(state.folders).ancestors(id)) {
        folder.expanded = true;
    }
}
function animateViewSwitch(
    element,
    direction,
    distance = 8,
    blur = 1,
    opacity = 0.8,
    duration = 180,
) {
    if (!element) return;
    for (const animation of element.getAnimations()) animation.cancel();
    if (reduceMotion()) return;
    element.animate(
        [
            {
                transform: 'translateX(' + direction * distance + 'px)',
                filter: 'blur(' + blur + 'px)',
                opacity,
            },
            { transform: 'translateX(0)', filter: 'blur(0px)', opacity: 1 },
        ],
        { duration, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
}
function animateChromeSwitch() {
    const tab = route === 'home' ? $('#home-tab span') : $('#tabs .tab.active .tab-open');
    for (const element of [tab, $('#status-document'), $('#save-status'), $('#cursor')]) {
        if (!element) continue;
        for (const animation of element.getAnimations()) animation.cancel();
        if (!reduceMotion())
            element.animate([{ opacity: 0.88 }, { opacity: 1 }], {
                duration: 110,
                easing: 'ease-out',
            });
    }
}
function nextUntitledName(extension) {
    return findUntitledName(state.scripts, state.tabs, extension);
}
function openScript(id) {
    const item = state.scripts.find((script) => script.id === id);
    if (!item) return;

    const switching = route === 'editor' && editor.getModel() && state.active !== id;
    const previousIndex = state.tabs.indexOf(state.active);
    if (!state.tabs.includes(id)) {
        if (hasOpenNameConflict(item, state.scripts, state.tabs)) {
            item.name = nextUntitledName(isJson(item) ? 'json' : 'lua');
        }
        state.tabs.push(id);
    }
    state.closedTabs = state.closedTabs.filter((value) => value !== id);
    const direction = state.tabs.indexOf(id) < previousIndex ? -1 : 1;
    const nextModel = modelFor(item);
    const changedModel = editor.getModel() !== nextModel;
    if (changedModel) {
        captureEditorView();
        viewTransition = true;
    }

    state.active = id;
    selectedFolder = item.configFor
        ? (state.scripts.find((script) => script.id === item.configFor)?.folderId ?? null)
        : (item.folderId ?? null);
    expandAncestors(selectedFolder);
    state.recent = [id, ...state.recent.filter((value) => value !== id)].slice(0, 10);
    if (changedModel) {
        editor.setModel(nextModel);
        displayedDocumentId = id;
    }
    persist();
    setRoute('editor');
    layoutEditor();
    if (changedModel) {
        restoreEditorView(id);
        viewTransition = false;
    }
    editor.render(true);
    if (item.dirty) scheduleDraft(item);
    else if (!checks.has(id)) checkScript(item, false);
    if (switching) {
        for (const animation of $('#editor-view').getAnimations()) animation.cancel();
        animateViewSwitch($('#code-editor'), direction);
        animateChromeSwitch();
    }
}
function newScript(folderId = selectedFolder, kind = 'lua') {
    const extension = kind === 'json' ? 'json' : 'lua';
    const id = 'script-' + crypto.randomUUID();
    state.scripts.push({
        id,
        folderId,
        name: nextUntitledName(extension),
        temporary: true,
        content:
            extension === 'json'
                ? JSON.stringify({ message: 'Hello World!' }, null, state.prefs.tabSize) + '\n'
                : 'print("Hello World!")\n',
        dirty: false,
        updated: Date.now(),
    });
    if (!persist()) {
        state.scripts.pop();
        addLog('Could not create script: workspace storage unavailable', 'error');
        return null;
    }
    openScript(id);
    editor.focus();
    return id;
}
function isPinned(id) {
    return state.pinnedTabs.includes(id);
}
function sortPinnedTabs() {
    state.tabs = orderPinnedTabs(state.tabs, state.pinnedTabs);
}
function toggleTabPin(id) {
    const item = state.scripts.find((s) => s.id === id);
    if (!item || isJson(item)) return;
    if (isPinned(id)) state.pinnedTabs = state.pinnedTabs.filter((value) => value !== id);
    else {
        if (!state.tabs.includes(id)) openScript(id);
        state.pinnedTabs.push(id);
    }
    sortPinnedTabs();
    persist();
    renderTabs();
}
function rememberClosedTabs(ids) {
    if (!ids.length || !state.prefs.closedTabRecovery) return;
    state.closedTabs = recordClosedTabs(state.closedTabs, ids);
}
function closeOtherTabs(id) {
    const pinned = new Set(state.pinnedTabs);
    const { kept, closed } = partitionTabs(
        state.tabs,
        (value) => value === id || pinned.has(value),
    );
    rememberClosedTabs(closed);
    state.tabs = kept;
    openScript(id);
}
function closeUnpinnedTabs() {
    const pinned = new Set(state.pinnedTabs);
    const { kept, closed } = partitionTabs(state.tabs, (id) => pinned.has(id));
    const active = state.active;
    rememberClosedTabs([
        ...closed.filter((id) => id !== active),
        ...closed.filter((id) => id === active),
    ]);
    state.tabs = kept;
    if (kept.length) openScript(kept.includes(active) ? active : kept[0]);
    else {
        persist();
        setRoute('home');
    }
}
function closeTab(id) {
    if (isPinned(id)) return;
    const i = state.tabs.indexOf(id);
    if (i < 0) return;
    rememberClosedTabs([id]);
    state.tabs.splice(i, 1);
    if (route === 'editor' && state.active === id) {
        const next = state.tabs[Math.max(0, i - 1)];
        if (next) openScript(next);
        else setRoute('home');
    }
    persist();
    renderTabs();
    updateStatus();
}
function reopenClosedTab() {
    if (!state.prefs.closedTabRecovery) return;
    const { id, remaining } = takeRecentClosedTab(state.closedTabs, state.tabs, state.scripts);
    state.closedTabs = remaining;
    if (id !== null) {
        openScript(id);
        editor.focus();
    } else persist();
}
function cycleTabs(direction) {
    const showingHome = route === 'home' || (route === 'settings' && lastWorkspaceRoute === 'home');
    const next = nextTabId(state.tabs, state.scripts, showingHome ? null : state.active, direction);
    if (next === undefined) return;
    if (next === null) {
        setRoute('home');
        $('#home-tab').focus({ preventScroll: true });
    } else {
        openScript(next);
        editor.focus();
    }
}

function renderNav() {
    const aside = $('#explorer'),
        button = $('#sidebar-toggle');
    if (!aside.classList.contains('animating')) {
        aside.classList.toggle('collapsed', !state.prefs.explorerVisible);
        sidebarAngle = state.prefs.explorerVisible ? 180 : 0;
        button.querySelector('.ui-icon').style.transform = 'rotate(' + sidebarAngle + 'deg)';
    }
    button.setAttribute('aria-expanded', String(state.prefs.explorerVisible));
    button.setAttribute(
        'aria-label',
        state.prefs.explorerVisible ? 'Hide explorer (Ctrl+B)' : 'Show explorer (Ctrl+B)',
    );
    $('#sidebar-resize').hidden =
        !state.prefs.explorerVisible || aside.classList.contains('animating');
}
function treeChildren(parent) {
    return createExplorerIndex(state.folders, state.scripts, state.explorerOrder).children(parent);
}
function workspaceControl(scope, key, id) {
    return (
        [...$(scope).querySelectorAll('[data-' + key + ']')].find(
            (node) => node.dataset[key] === id,
        ) || null
    );
}
function focusedWorkspaceControl(scope) {
    const active = document.activeElement?.closest('[data-file],[data-folder]');
    if (!active || !active.closest(scope)) return null;
    return {
        key: active.dataset.folder ? 'folder' : 'file',
        id: active.dataset.folder || active.dataset.file,
    };
}
function restoreWorkspaceFocus(scope, key, id) {
    const control = workspaceControl(scope, key, id);
    if (control?.getClientRects().length && getComputedStyle(control).visibility !== 'hidden')
        control.focus({ preventScroll: true });
}
function renderFiles() {
    const focused = focusedWorkspaceControl('#file-list');
    const tree = createExplorerIndex(state.folders, state.scripts, state.explorerOrder);
    $('#root-toggle').setAttribute('aria-expanded', String(state.rootExpanded));
    $('#root-toggle').classList.toggle('closed', !state.rootExpanded);
    const build = (parent, depth) => {
        if (depth > 18) return '';
        return tree
            .children(parent)
            .map(({ kind, item: f }) =>
                kind === 'folder'
                    ? `<button draggable="true" class="folder-row ${selectedFolder === f.id ? 'folder-selected' : ''}" style="--depth:${depth}" data-folder="${esc(f.id)}" aria-expanded="${Boolean(f.expanded)}" aria-label="${esc(tree.path(f.id))}">${icon(f.expanded ? 'down' : 'chevron')}${icon('folder')}<span>${esc(f.name)}</span></button>${f.expanded ? build(f.id, depth + 1) : ''}`
                    : `<button draggable="true" class="file-row ${route === 'editor' && state.active === f.id ? 'selected' : ''}" style="--depth:${depth}" data-file="${esc(f.id)}" aria-label="${esc([tree.path(f.folderId), f.name].filter(Boolean).join('/'))}">${fileIcon(f)}<span>${esc(f.name)}</span>${externalChanges.has(f.id) ? icon('warning', 'external-file-mark') : f.dirty ? '<i class="dirty-dot"></i>' : ''}</button>`,
            )
            .join('');
    };
    $('#file-list').innerHTML = build(null, 0) || '<p class="tree-empty">No files yet.</p>';
    syncSection('scripts', state.rootExpanded);
    renderAutoruns();
    if (nameTask?.inline && nameTask.origin === 'tree') positionInlineRename();
    if (focused) restoreWorkspaceFocus('#file-list', focused.key, focused.id);
}
function renderAutoruns() {
    const entries = state.autoruns.filter((entry) =>
        state.scripts.some((s) => s.id === entry.scriptId && !s.temporary && !isJson(s)),
    );
    $('#autorun-toggle').setAttribute('aria-expanded', String(state.autorunsExpanded));
    $('#autorun-toggle').classList.toggle('closed', !state.autorunsExpanded);
    $('#autorun-list').innerHTML =
        entries
            .map((entry) => {
                const item = state.scripts.find((s) => s.id === entry.scriptId),
                    c = entry.conditions || {};
                const labels =
                    [c.version, c.client].filter(Boolean).join(' / ') || 'Any version and client';
                return `<button draggable="true" class="autorun-row ${route === 'editor' && state.active === item.id ? 'selected' : ''}" data-autorun="${esc(item.id)}" aria-description="${esc(labels)} - Not evaluated">${icon('clock')}<span>${esc(item.name)}</span><i class="autorun-status" aria-label="Requires review"></i></button>`;
            })
            .join('') || '<p class="tree-empty">No entries</p>';
    syncSection('autoruns', state.autorunsExpanded);
}
function loadAutorunConditions() {
    const entry = state.autoruns.find((a) => a.scriptId === $('#autorun-script').value),
        c = entry?.conditions || {};
    $('#autorun-version').value = c.version || '';
    $('#autorun-client').value = c.client || '';
}
function openAutorun(id = null) {
    if (!state.prefs.explorerVisible) toggleExplorer(true);
    ensureSectionExpanded('autoruns');
    renderNav();
    renderAutoruns();
    const named = state.scripts.filter((s) => !s.temporary && !isJson(s));
    $('#autorun-script').innerHTML = named
        .map(
            (s) =>
                `<option value="${esc(s.id)}">${esc([folderPath(s.folderId), s.name].filter(Boolean).join('/'))}</option>`,
        )
        .join('');
    const selected = id || state.active;
    if (named.some((s) => s.id === selected)) $('#autorun-script').value = selected;
    $('#autorun-error').textContent = named.length
        ? ''
        : 'Save a script before adding it to Autoruns.';
    $('#autorun-save').disabled = !named.length;
    loadAutorunConditions();
    $('#autorun-inline').hidden = false;
    syncThemedSelect($('#autorun-script'));
    themedSelects.get($('#autorun-script'))?.trigger.focus();
}
function closeAutorun() {
    if (themedSelectActive?.select.id === 'autorun-script') closeThemedSelect();
    $('#autorun-inline').hidden = true;
    if (route === 'editor') editor.focus();
}
function saveAutorun() {
    const scriptId = $('#autorun-script').value;
    if (!state.scripts.some((s) => s.id === scriptId && !s.temporary && !isJson(s))) return;
    const version = $('#autorun-version').value.trim(),
        client = $('#autorun-client').value.trim();
    if (version.length > 60 || client.length > 60) {
        $('#autorun-error').textContent = 'Invalid conditions';
        return;
    }
    const previous = state.autoruns;
    const entry = { scriptId, conditions: { version, client } };
    state.autoruns = previous.some((a) => a.scriptId === scriptId)
        ? previous.map((a) => (a.scriptId === scriptId ? entry : a))
        : [...previous, entry];
    state.autorunsExpanded = true;
    if (!persist()) {
        state.autoruns = previous;
        $('#autorun-error').textContent = 'Could not save conditions.';
        return;
    }
    renderAutoruns();
    closeAutorun();
}
function removeAutorun(id) {
    const previous = state.autoruns;
    state.autoruns = previous.filter((a) => a.scriptId !== id);
    if (!persist()) {
        state.autoruns = previous;
        addLog('Could not remove Autorun entry', 'error');
    }
    renderAutoruns();
}

function layoutEditor() {
    if (!layoutMotions.size && route === 'editor') editor.layout();
}
function beginLayoutMotion(name) {
    if (!layoutMotions.size) editor.updateOptions({ automaticLayout: false });
    if (name === 'dock' && route === 'editor' && !layoutMotions.has('dock')) {
        $('#code-editor').style.flex = `0 0 ${editor.getLayoutInfo().height}px`;
    }
    layoutMotions.add(name);
}
function layoutSidebarFrame() {
    if (route !== 'editor') return;
    const host = $('#code-editor');
    const width = host.clientWidth;
    const height = host.clientHeight;
    const current = editor.getLayoutInfo();
    if (width > 0 && height > 0 && (current.width !== width || current.height !== height)) {
        editor.layout({ width, height });
    }
}
function endLayoutMotion(name) {
    if (!layoutMotions.delete(name)) return;
    if (name === 'dock') $('#code-editor').style.flex = '';
    if (layoutMotions.size) {
        if (layoutMotions.has('sidebar')) layoutSidebarFrame();
        return;
    }
    editor.updateOptions({ automaticLayout: true });
    layoutEditor();
}

const FRAME_TIMER_MS = 8;
function queueUiFrame(callback) {
    // Hidden smoke-test windows do not receive compositor frames.
    const timer = document.hidden || new URLSearchParams(location.search).has('smoke');
    const id = timer
        ? setTimeout(() => callback(performance.now()), FRAME_TIMER_MS)
        : requestAnimationFrame(callback);
    return { timer, id };
}
function cancelUiFrame(frame) {
    if (!frame) return;
    if (frame.timer) clearTimeout(frame.id);
    else cancelAnimationFrame(frame.id);
}
function animateUI(duration, step, finish) {
    return animateFrames(duration, step, finish, {
        now: () => performance.now(),
        queue: queueUiFrame,
        cancel: cancelUiFrame,
    });
}
let sidebarAnimation = null;
const sidebarGrip = $('#sidebar-resize');
let sidebarDrag = null;
let sidebarFrame = null;
const sidebarMax = () => sidebarMaximum($('#app').clientWidth);
const clampSidebarWidth = (width) => clampSidebarWidthForWindow(width, $('#app').clientWidth);

function syncSidebarWidth() {
    const aside = $('#explorer');
    const saved = state.prefs.sidebarWidth;
    if (Number.isFinite(saved))
        aside.style.setProperty('--sidebar-width', `${clampSidebarWidth(saved)}px`);
    else aside.style.removeProperty('--sidebar-width');
    sidebarGrip.setAttribute('aria-valuemin', String(SIDEBAR_MIN_WIDTH));
    sidebarGrip.setAttribute('aria-valuemax', String(sidebarMax()));
    sidebarGrip.setAttribute(
        'aria-valuenow',
        String(parseFloat(getComputedStyle(aside).getPropertyValue('--sidebar-width'))),
    );
}
function resizeSidebar(width, save = false) {
    state.prefs.sidebarWidth = clampSidebarWidth(width);
    syncSidebarWidth();
    layoutSidebarFrame();
    if (save) persist();
}
function finishSidebarDrag() {
    if (!sidebarDrag) return;
    cancelUiFrame(sidebarFrame);
    sidebarFrame = null;
    resizeSidebar(sidebarDrag.desiredWidth, true);
    sidebarDrag = null;
    sidebarGrip.classList.remove('dragging');
    endLayoutMotion('sidebar');
}
sidebarGrip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || sidebarGrip.hidden) return;
    const width = $('#explorer').getBoundingClientRect().width;
    sidebarDrag = { startX: event.clientX, startWidth: width, desiredWidth: width };
    beginLayoutMotion('sidebar');
    sidebarGrip.setPointerCapture(event.pointerId);
    sidebarGrip.classList.add('dragging');
    event.preventDefault();
});
sidebarGrip.addEventListener('pointermove', (event) => {
    if (!sidebarDrag) return;
    sidebarDrag.desiredWidth = clampSidebarWidth(
        sidebarDrag.startWidth + event.clientX - sidebarDrag.startX,
    );
    if (sidebarFrame) return;
    sidebarFrame = queueUiFrame(() => {
        sidebarFrame = null;
        if (sidebarDrag) resizeSidebar(sidebarDrag.desiredWidth);
    });
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    sidebarGrip.addEventListener(event, finishSidebarDrag);
}
sidebarGrip.addEventListener('keydown', (event) => {
    if (sidebarGrip.hidden || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? RESIZE_KEY_STEP : -RESIZE_KEY_STEP;
    resizeSidebar($('#explorer').getBoundingClientRect().width + delta, true);
});
sidebarGrip.addEventListener('dblclick', () => {
    delete state.prefs.sidebarWidth;
    syncSidebarWidth();
    layoutSidebarFrame();
    persist();
});
syncSidebarWidth();
window.addEventListener('resize', syncSidebarWidth);
function toggleExplorer(force) {
    const next = typeof force === 'boolean' ? force : !state.prefs.explorerVisible;
    const aside = $('#explorer');
    const arrow = $('#sidebar-toggle .ui-icon');
    if (next === state.prefs.explorerVisible && !aside.classList.contains('animating')) return;
    finishSidebarDrag();
    const from = aside.getBoundingClientRect().width;
    const fromAngle = sidebarAngle;
    sidebarAnimation?.();
    sidebarAnimation = null;
    state.prefs.explorerVisible = next;
    persist();
    const target = next
        ? parseFloat(getComputedStyle(aside).getPropertyValue('--sidebar-width'))
        : SIDEBAR_COLLAPSED_WIDTH;
    const targetAngle = next ? 180 : 0;
    if (reduceMotion()) {
        aside.classList.remove('animating');
        aside.style.flexBasis = '';
        renderNav();
        endLayoutMotion('sidebar');
        layoutEditor();
        return;
    }
    beginLayoutMotion('sidebar');
    aside.classList.remove('collapsed');
    aside.classList.add('animating');
    aside.style.flexBasis = `${from}px`;
    renderNav();
    sidebarAnimation = animateUI(
        LAYOUT_ANIMATION_MS,
        (eased) => {
            aside.style.flexBasis = `${interpolate(from, target, eased)}px`;
            sidebarAngle = interpolate(fromAngle, targetAngle, eased);
            arrow.style.transform = `rotate(${sidebarAngle}deg)`;
            layoutSidebarFrame();
        },
        () => {
            sidebarAnimation = null;
            aside.classList.remove('animating');
            aside.style.flexBasis = '';
            renderNav();
            endLayoutMotion('sidebar');
        },
    );
}
const sectionAnimations = new Map();
function ensureSectionExpanded(name) {
    const key = name === 'scripts' ? 'rootExpanded' : 'autorunsExpanded',
        body = $('#' + name + '-body');
    if (!state[key] || sectionAnimations.has(name)) {
        sectionAnimations.get(name)?.();
        sectionAnimations.delete(name);
        state[key] = true;
        body.classList.remove('animating');
        body.style.height = '';
        body.hidden = false;
    }
}
function syncSection(name, expanded) {
    const body = $('#' + name + '-body');
    if (!body.classList.contains('animating')) body.hidden = !expanded;
}
function toggleSection(name) {
    const key = name === 'scripts' ? 'rootExpanded' : 'autorunsExpanded',
        body = $('#' + name + '-body'),
        from = body.hidden ? 0 : body.getBoundingClientRect().height,
        next = !state[key];
    sectionAnimations.get(name)?.();
    sectionAnimations.delete(name);
    state[key] = next;
    if (name === 'scripts') selectedFolder = null;
    persist();
    if (reduceMotion()) {
        body.classList.remove('animating');
        body.style.height = '';
        if (name === 'autoruns' && !next) closeAutorun();
        renderFiles();
        return;
    }
    body.hidden = false;
    body.classList.add('animating');
    body.style.height = from + 'px';
    renderFiles();
    const target = next ? body.scrollHeight : 0;
    const cancel = animateUI(
        SECTION_ANIMATION_MS,
        (eased) => {
            body.style.height = interpolate(from, target, eased) + 'px';
        },
        () => {
            sectionAnimations.delete(name);
            body.classList.remove('animating');
            body.style.height = '';
            if (name === 'autoruns' && !state[key]) closeAutorun();
            syncSection(name, state[key]);
        },
    );
    sectionAnimations.set(name, cancel);
}

function renderTabs() {
    const focused = focusedWorkspaceControl('#tabs');
    $('#execute-script').hidden = route !== 'editor' || !script() || isJson(script());
    $('#home-tab').classList.toggle('active', route === 'home');
    $('#tabs').innerHTML = state.tabs
        .map((id) => state.scripts.find((s) => s.id === id))
        .filter(Boolean)
        .map(
            (s) =>
                `<div draggable="true" data-order-tab="${esc(s.id)}" class="tab ${route === 'editor' && state.active === s.id ? 'active' : ''}"><button class="tab-open" data-file="${esc(s.id)}">${fileIcon(s)}<span>${esc(s.name)}</span>${s.dirty ? '<i class="dirty-dot"></i>' : ''}</button>${isPinned(s.id) ? '<span class="tab-pin" role="img" aria-label="Pinned tab">' + icon('pin') + '</span>' : `<button class="tab-close" data-close="${esc(s.id)}" aria-label="Close ${esc(s.name)}">${icon('close')}</button>`}</div>`,
        )
        .join('');
    if (nameTask?.inline && nameTask.origin === 'tab') positionInlineRename();
    if (focused) restoreWorkspaceFocus('#tabs', focused.key, focused.id);
}
function setStatusText(id, text) {
    const node = $('#' + id);
    if (node.textContent !== text) node.textContent = text;
}
function updateCursorStatus() {
    const p = editor.getPosition(),
        editing = route === 'editor';
    setStatusText('cursor', editing ? `Ln ${p?.lineNumber || 1}, Col ${p?.column || 1}` : '-');
}
function updateSaveStatus() {
    const active = script(),
        editing = route === 'editor',
        node = $('#save-status');
    const status = editing
        ? active.temporary
            ? 'temporary'
            : pending.has(active.id) && state.prefs.autosave
              ? 'saving'
              : active.dirty
                ? 'unsaved'
                : 'saved'
        : '';
    setStatusText(
        'save-status',
        { temporary: 'Temporary', saving: 'Saving...', unsaved: 'Unsaved', saved: 'Saved' }[
            status
        ] || '',
    );
    if (node.dataset.state !== status) node.dataset.state = status;
    node.classList.toggle('unsaved', editing && active.dirty);
}
function updateStatus() {
    const active = script(),
        editing = route === 'editor';
    const footer = $('.workspace-footer');
    if (footer.dataset.view !== route) footer.dataset.view = route;
    setStatusText(
        'status-document',
        editing ? active.name : navigation.find(([id]) => id === route)?.[2] || 'Workspace',
    );
    setStatusText(
        'spaces',
        (state.prefs.indentStyle === 'spaces' ? 'Spaces: ' : 'Tabs: ') + state.prefs.tabSize,
    );
    $('#cursor').disabled = !editing;
    if (!editing) closeGotoLine();
    updateCursorStatus();
    updateSaveStatus();
    const running = runningScripts.get(active?.id);
    $('#execute-script').disabled =
        !runtimeAttached || runtimeBusy || !!running || !editing || isJson(active);
    $('#reload-runtime').hidden = !runtimeAttached || runtimeApiVersion < 8;
    $('#reload-runtime').disabled = runtimeBusy;
    $('#stop-script').hidden = !editing || !running;
    $('#stop-script').disabled = !!running?.stopping;
    $('#stop-script').textContent = running?.stopping ? 'Stopping...' : 'Stop';
    $('#stop-all-scripts').hidden = !runningScripts.size;
    $('#execute-script').setAttribute(
        'aria-label',
        runtimeAttached ? 'Execute in Minecraft' : 'Execute (no runtime connected)',
    );
    updateExternalNotice();
}
function renderHome() {
    const saved = state.scripts.filter((s) => !s.temporary),
        recent = state.recent.filter((id) => saved.some((s) => s.id === id));
    const ids = [
        ...new Set([
            ...recent,
            ...[...saved].sort((a, b) => (b.updated || 0) - (a.updated || 0)).map((s) => s.id),
        ]),
    ];
    $('#home-summary').textContent =
        `${saved.length} saved file${saved.length === 1 ? '' : 's'} · ${state.tabs.length} open tab${state.tabs.length === 1 ? '' : 's'}`;
    $('#recent-list').innerHTML =
        ids
            .slice(0, 6)
            .map((id) => saved.find((s) => s.id === id))
            .filter(Boolean)
            .map(
                (s) =>
                    `<button class="recent-row" data-file="${esc(s.id)}">${fileIcon(s)}<span class="recent-name">${esc(s.name)}</span><small class="recent-path">${esc(s.configFor ? 'Configs' : ['Scripts', folderPath(s.folderId)].filter(Boolean).join(' / '))}</small><time>${esc(recentTime(s.updated))}</time>${icon('chevron')}</button>`,
            )
            .join('') ||
        '<div class="home-empty">No saved files yet. Create a new script or open a file.</div>';
    if (nameTask?.inline && nameTask.origin === 'recent') positionInlineRename();
}
function recentTime(value) {
    const date = new Date(Number(value));
    if (!Number.isFinite(+date) || +date <= 0) return '—';
    const minutes = Math.max(0, Math.floor((Date.now() - date) / 60000));
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
    if (minutes < 10080) return `${Math.floor(minutes / 1440)}d ago`;
    return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
    });
}

function configName(owner) {
    return owner.name.replace(/\.lua$/i, '') + '.config.json';
}
function configContent(id) {
    return (
        state.configDrafts[id] ??
        state.configs[id] ??
        JSON.stringify({ enabled: true }, null, state.prefs.tabSize) + '\n'
    );
}
function openConfig(id) {
    const owner = state.scripts.find(
        (s) => s.id === id && !s.temporary && !isJson(s) && !s.configFor,
    );
    if (!owner) return;
    let doc = state.scripts.find((s) => s.configFor === id);
    const creating = !doc;
    if (!doc) {
        doc = {
            id: 'config-' + id,
            configFor: id,
            name: configName(owner),
            content: configContent(id),
            temporary: false,
            dirty: true,
            updated: Date.now(),
        };
        state.scripts.push(doc);
        if (!persist()) {
            state.scripts.pop();
            addLog('Could not open configuration: workspace storage unavailable.', 'error');
            return;
        }
    }
    doc.name = configName(owner);
    openScript(doc.id);
    if (creating) void saveScript(doc, false);
}

function setRoute(next) {
    if (next === 'editor' && !state.tabs.includes(state.active))
        return openScript(state.tabs[0] || script().id);
    const previous = route,
        changed = next !== previous;
    const restoreSettingsFocus =
        previous === 'settings' && $('#settings-view').contains(document.activeElement);
    if (changed) {
        if (previous === 'editor') captureEditorView();
        closeThemedSelect();
        closeColorPicker();
        closeEditorMenu();
        closeUiTooltip();
        if (next !== 'editor') closeEditorFind(false);
        for (const [id] of navigation)
            for (const animation of $(`#${id}-view`).getAnimations()) animation.cancel();
        for (const animation of $('#code-editor').getAnimations()) animation.cancel();
    }
    route = next;
    if (next !== 'settings') lastWorkspaceRoute = next;
    $('#settings-open').setAttribute('aria-pressed', String(next === 'settings'));
    for (const [id] of navigation)
        $(`#${id}-view`).hidden =
            id !== next && !(next === 'settings' && id === lastWorkspaceRoute);
    for (const element of [$('.titlebar'), $('.app-layout'), $('.workspace-footer')])
        element.inert = next === 'settings';
    if (next === 'settings') {
        renderSettings();
        if (changed) $('[data-settings-section].active').focus({ preventScroll: true });
        return;
    }
    renderNav();
    renderFiles();
    renderTabs();
    updateStatus();
    renderPanel();
    if (next === 'editor') {
        requestAnimationFrame(layoutEditor);
        if (changed && !viewTransition && displayedDocumentId) {
            viewTransition = true;
            layoutEditor();
            restoreEditorView(displayedDocumentId);
            viewTransition = false;
        }
    }
    if (next === 'home') renderHome();
    if (previous === 'settings' && recordingAction) cancelKeybindCapture();
    if (restoreSettingsFocus) $('#settings-open').focus({ preventScroll: true });
    if (changed && previous !== 'settings') {
        const direction =
            navigation.findIndex(([id]) => id === next) <
            navigation.findIndex(([id]) => id === previous)
                ? -1
                : 1;
        animateViewSwitch($(`#${next}-view`), direction);
        animateChromeSwitch();
    }
}

function addLog(message, kind = 'info', source = null, render = true) {
    const time = new Date().toLocaleTimeString([], {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
    appendConsoleLog(logs, { time, message, kind, source });
    if (render) renderPanel();
}
function runtimeOutput(output, kind, id, version) {
    for (const line of (output || '').split(/\r?\n/).filter(Boolean).slice(-150)) {
        const location = kind === 'error' ? luaErrorLine(line) : null;
        addLog(line, kind, location && id ? { id, version, line: location } : null, false);
    }
}
async function attachRuntime() {
    if (runtimeBusy) return;
    runtimeBusy = true;
    $('#attachment-status').disabled = true;
    try {
        const result = await window.catfoodDesktop.attach();
        if (!result.ok) throw Error(result.error || 'Attachment failed');
        if (result.cancelled) return;
        runtimeAttached = true;
        runtimeApiVersion = result.runtime?.apiVersion || 1;
        if (result.scriptEvents?.length) scriptUpdates({ events: result.scriptEvents });
        $('#attachment-status').textContent = 'Attached · ' + result.pid;
        $('#attachment-status').title = result.runtime?.updateNeeded
            ? 'Runtime update available: reload API 8+ runtimes, or restart Minecraft once for older versions.'
            : 'Connected to Minecraft';
        if (result.runtime?.updateNeeded)
            addLog(
                'Minecraft has an older Catfood runtime loaded. API 8+ can use Reload runtime; older versions need one Minecraft restart.',
                'info',
            );
        addLog('Attached to Minecraft process ' + result.pid, 'success');
    } catch (error) {
        addLog('Could not attach: ' + error.message, 'error');
    } finally {
        runtimeBusy = false;
        $('#attachment-status').disabled = false;
        updateStatus();
    }
}
async function reloadRuntime() {
    if (runtimeBusy || !runtimeAttached || runtimeApiVersion < 8) return;
    runtimeBusy = true;
    $('#attachment-status').disabled = true;
    updateStatus();
    addLog('Reloading the game runtime; running scripts will stop.', 'info');
    try {
        const result = await window.catfoodDesktop.reloadRuntime();
        if (result.scriptEvents?.length) scriptUpdates({ events: result.scriptEvents });
        if (!result.ok) throw Error(result.error || 'Runtime reload failed');
        runtimeAttached = true;
        runtimeApiVersion = result.runtime.apiVersion;
        $('#attachment-status').textContent = 'Attached · ' + result.pid;
        $('#attachment-status').title = 'Connected to Minecraft';
        addLog('Runtime reloaded: ' + result.runtime.version, 'success');
    } catch (error) {
        addLog('Could not reload runtime: ' + error.message, 'error');
        const status = await window.catfoodDesktop.runtimeStatus().catch(() => null);
        runtimeAttached = !!status?.attached;
        runtimeApiVersion = status?.runtime?.apiVersion || 0;
        if (!runtimeAttached) $('#attachment-status').textContent = 'Not attached';
    } finally {
        runtimeBusy = false;
        $('#attachment-status').disabled = false;
        updateStatus();
    }
}
async function stopRuntime(all = false) {
    const ids = all ? [...runningScripts.keys()] : [state.active];
    for (const id of ids) {
        const run = runningScripts.get(id);
        if (run) run.stopping = true;
    }
    updateStatus();
    try {
        const result = await window.catfoodDesktop.stopScript(all ? null : state.active);
        if (!result.ok) throw Error(result.error || 'Stop failed');
        if (!result.requested) {
            for (const id of ids) runningScripts.delete(id);
            updateStatus();
        }
        addLog(all ? 'Requested unloading of all scripts.' : 'Requested script unload.');
    } catch (error) {
        for (const id of ids) {
            const run = runningScripts.get(id);
            if (run) run.stopping = false;
        }
        addLog('Could not stop: ' + error.message, 'error');
        updateStatus();
    }
}
function rememberScriptProfile(record, force = false) {
    if (!record.documentId) return;
    const previous = scriptProfiles.get(record.documentId);
    if (!force && previous?.id && previous.id !== record.id) return;
    let profile = record.profile || previous?.profile;
    if (!record.running && !record.profile && profile)
        profile = { ...profile, memoryBytes: 0, tasks: 0, listeners: 0 };
    scriptProfiles.set(record.documentId, {
        documentId: record.documentId,
        id: record.id,
        name: record.name || previous?.name || 'Script',
        version: record.version ?? previous?.version,
        state: record.state,
        profile,
        profileError: record.profileError,
    });
    while (scriptProfiles.size > 32) {
        const oldest = [...scriptProfiles.keys()].find((id) => !runningScripts.has(id));
        if (!oldest) break;
        scriptProfiles.delete(oldest);
    }
    renderScriptProfiling(!record.running);
}
function renderScriptProfiling(force = false) {
    const element = document.getElementById('script-profiling');
    if (!element || panel !== 'problems' || collapsed) return;
    const now = performance.now();
    if (!force && profileRenderedDocument === state.active && now - profileRenderedAt < 1000)
        return;
    if (!force && element.querySelector('button:active')) return;
    const focused = element.contains(document.activeElement) ? document.activeElement : null;
    const focusSelector = focused?.dataset.profileDocument
        ? '[data-profile-document="' + CSS.escape(focused.dataset.profileDocument) + '"]'
        : focused?.dataset.profileLine
          ? '[data-profile-line="' + CSS.escape(focused.dataset.profileLine) + '"]'
          : null;
    const scrollLeft = element.querySelector('.profile-table-scroll')?.scrollLeft || 0;
    const records = [...scriptProfiles.values()].filter((record) =>
        state.scripts.some((item) => item.id === record.documentId),
    );
    const selected = scriptProfiles.get(state.active),
        model = editor.getModel();
    element.innerHTML = profilingPanel(records, state.active, {
        attached: runtimeAttached,
        apiVersion: runtimeApiVersion,
        canNavigate: !!selected && model?.getVersionId() === selected.version,
    });
    if (focusSelector) element.querySelector(focusSelector)?.focus({ preventScroll: true });
    const table = element.querySelector('.profile-table-scroll');
    if (table) table.scrollLeft = scrollLeft;
    profileRenderedAt = now;
    profileRenderedDocument = state.active;
}
function scriptUpdates(record) {
    if (record.error) {
        addLog('Script connection: ' + record.error, 'error');
        return;
    }
    for (const event of record.events || []) {
        if (event.reason === 'process-exited') {
            runtimeAttached = false;
            runtimeApiVersion = 0;
            $('#attachment-status').textContent = 'Not attached';
            $('#attachment-status').title = 'Minecraft exited';
        }
        const run = runningScripts.get(event.documentId);
        if (!run?.id || run.id === event.id) rememberScriptProfile(event);
        runtimeOutput(
            event.output,
            event.state === 'failed' ? 'error' : 'info',
            event.documentId,
            event.version,
        );
        if (!event.running) {
            if (!run?.id || run.id === event.id) runningScripts.delete(event.documentId);
            addLog(
                (event.state === 'failed'
                    ? 'Failed '
                    : event.state === 'stopped'
                      ? 'Stopped '
                      : 'Finished ') + (event.name || run?.name || 'script'),
                event.state === 'failed' ? 'error' : 'success',
                null,
                false,
            );
        }
    }
    updateStatus();
    renderPanel();
}
async function executeRuntime() {
    if (!runtimeAttached || runtimeBusy || route !== 'editor' || isJson(script())) return;
    const item = script();
    const model = editor.getModel(),
        source = editor.getValue(),
        version = model.getVersionId();
    const managed = runtimeApiVersion >= 5;
    if (managed) {
        runningScripts.set(item.id, { name: item.name, version });
        scriptProfiles.delete(item.id);
    }
    runtimeBusy = true;
    updateStatus();
    addLog('Running ' + item.name + ' in Minecraft');
    try {
        const result = managed
            ? await window.catfoodDesktop.startScript({
                  documentId: item.id,
                  name: item.name,
                  version,
                  source,
                  memoryLimitMb: state.prefs.scriptMemoryMb,
              })
            : await window.catfoodDesktop.execute(source);
        if (managed && runningScripts.has(item.id)) runningScripts.get(item.id).id = result.id;
        if (result.priorEvents?.length) scriptUpdates({ events: result.priorEvents });
        if (managed && result.id)
            rememberScriptProfile(
                { ...result, documentId: item.id, name: item.name, version },
                true,
            );
        runtimeOutput(result.output, result.ok ? 'info' : 'error', item.id, version);
        if (managed && result.state === 'stopping' && runningScripts.has(item.id))
            runningScripts.get(item.id).stopping = true;
        if (managed && !result.running) runningScripts.delete(item.id);
        if (!result.ok) addLog(result.error || 'Script failed', 'error');
        else if (result.running)
            addLog(item.name + ' is running; use Stop to unload it.', 'success');
        else addLog((result.state === 'stopped' ? 'Stopped ' : 'Finished ') + item.name, 'success');
    } catch (error) {
        addLog('Execution failed: ' + error.message, 'error');
    } finally {
        runtimeBusy = false;
        updateStatus();
    }
}
function cancelPending(id) {
    const timer = pending.get(id);
    if (timer) clearTimeout(timer);
    pending.delete(id);
}
function scheduleDraft(item) {
    cancelPending(item.id);
    pending.set(
        item.id,
        setTimeout(() => {
            pending.delete(item.id);
            if (state.prefs.autosave) void saveScript(item, false);
            checkScript(item, false);
            updateStatus();
        }, 600),
    );
    updateProblemStatus();
}
function sourceRecord(item, name = item.name) {
    return { id: item.id, parts: [...pathParts(item.folderId), name], content: item.content };
}
async function saveScript(item = script(), report = true) {
    if (movingFiles.has(item.id) || fileOperations.has(item.id)) return false;
    if (externalChanges.has(item.id)) {
        if (report) addLog('File changed outside Catfood. Reload or Save As a copy.', 'error');
        return false;
    }
    const snapshot = sourceRecord(item);
    let result = { ok: true };
    if (item.configFor) {
        try {
            const value = JSON.parse(snapshot.content);
            if (!value || typeof value !== 'object' || Array.isArray(value))
                throw Error('Configuration must be a JSON object');
        } catch {
            state.configDrafts[item.configFor] = snapshot.content;
            item.dirty = true;
            persist();
            renderTabs();
            updateStatus();
            return false;
        }
        try {
            result = await window.catfoodDesktop.saveConfig({
                scriptId: item.configFor,
                content: snapshot.content,
            });
        } catch (error) {
            result = { ok: false, error: error.message };
        }
    } else if (!item.temporary) {
        try {
            result = await window.catfoodDesktop.saveSource(snapshot);
        } catch (error) {
            result = { ok: false, error: error.message };
        }
    }
    if (!state.scripts.includes(item)) return false;
    if (
        item.content !== snapshot.content ||
        item.name !== snapshot.parts.at(-1) ||
        folderPath(item.folderId) !== snapshot.parts.slice(0, -1).join('/')
    )
        return result.ok;
    item.dirty = !result.ok;
    if (!Number.isFinite(item.updated) || item.updated <= 0) item.updated = Date.now();
    if (item.configFor && result.ok) {
        state.configs[item.configFor] = snapshot.content;
        delete state.configDrafts[item.configFor];
    } else if (item.configFor) state.configDrafts[item.configFor] = snapshot.content;
    if (!persist()) {
        item.dirty = true;
        result = { ok: false, error: 'Workspace storage unavailable' };
    }
    if (!result.ok) {
        addLog(`Could not save ${item.name}: ${result.error}`, 'error');
        void inspectExternalChanges();
    } else if (report && !item.temporary) addLog(`Saved ${item.name}`, 'success');
    renderFiles();
    renderTabs();
    updateStatus();
    return result.ok;
}
const saveAsPending = new Set();
function ensureWorkspaceFolders(parts) {
    return ensureFolderPath(state.folders, parts);
}
async function saveAsScript(id, firstSave = false) {
    const item = state.scripts.find((s) => s.id === id && !s.configFor);
    if (!item || saveAsPending.has(id) || movingFiles.has(id)) return;
    const snapshot = { ...sourceRecord(item), temporary: item.temporary, firstSave };
    saveAsPending.add(id);
    try {
        const result = await window.catfoodDesktop.saveAs(snapshot);
        if (!result.ok) throw Error(result.error || 'Save As failed');
        if (result.cancelled) return;
        if (result.kind === 'export') {
            addLog('Saved copy to ' + result.filePath, 'success');
            return;
        }
        if (result.kind !== 'workspace' || !result.parts?.length)
            throw Error('Invalid Save As result');
        const folderId = ensureWorkspaceFolders(result.parts.slice(0, -1)),
            name = result.parts.at(-1);
        let doc = state.scripts.find((s) => s.id === result.id);
        if (!doc) {
            doc = {
                id: result.id,
                content: snapshot.content,
                temporary: false,
                dirty: false,
                updated: Date.now(),
                name,
                folderId,
            };
            state.scripts.push(doc);
        } else {
            cancelPending(doc.id);
            doc.name = name;
            doc.folderId = folderId;
            doc.temporary = false;
            doc.dirty = doc.content !== snapshot.content;
            doc.updated = Date.now();
            if (isJson(doc) && isPinned(doc.id)) {
                state.pinnedTabs = state.pinnedTabs.filter((value) => value !== doc.id);
                sortPinnedTabs();
            }
        }
        monaco.editor.setModelLanguage(modelFor(doc), isJson(doc) ? 'json' : 'lua');
        if (!persist()) {
            doc.dirty = true;
            addLog('File saved, but workspace storage is unavailable.', 'error');
        }
        expandAncestors(folderId);
        openScript(doc.id);
        addLog('Saved ' + name, 'success');
        if (firstSave) checkScript(doc, true);
    } catch (error) {
        addLog('Could not save as: ' + error.message, 'error');
    } finally {
        saveAsPending.delete(id);
    }
}
function importFolderParts(folderId = selectedFolder) {
    return pathParts(folderId);
}
function addImportedDocument(file) {
    let item = state.scripts.find((s) => s.id === file.id);
    if (!item) {
        item = {
            id: file.id,
            name: file.parts.at(-1),
            folderId: ensureWorkspaceFolders(file.parts.slice(0, -1)),
            content: file.content,
            temporary: false,
            dirty: false,
            updated: Date.now(),
        };
        state.scripts.push(item);
    }
    if (file.changed) {
        externalChanges.set(item.id, { state: 'modified', digest: file.digest });
        dismissedExternalChanges.delete(item.id);
    }
    expandAncestors(item.folderId);
    if (!state.tabs.includes(item.id)) state.tabs.push(item.id);
    return item.id;
}
function consumeImports(result) {
    if (!result.ok) {
        addLog(result.error || 'Could not import files', 'error');
        return;
    }
    let last = null;
    for (const file of result.imported || []) last = addImportedDocument(file);
    for (const error of result.errors || [])
        addLog('Could not import ' + error.name + ': ' + error.error, 'error');
    if (last) {
        persist();
        openScript(last);
        renderFiles();
    }
}
async function openExistingFiles() {
    try {
        consumeImports(await window.catfoodDesktop.openFiles(importFolderParts()));
    } catch (error) {
        addLog('Could not open files: ' + error.message, 'error');
    }
}
async function duplicateWorkspaceFile(id) {
    const item = state.scripts.find((s) => s.id === id && !s.configFor);
    if (!item) return;
    if (item.temporary) {
        const clone = newScript(item.folderId ?? null, isJson(item) ? 'json' : 'lua');
        if (clone) modelFor(script()).setValue(item.content);
        return;
    }
    try {
        const result = await window.catfoodDesktop.duplicateSource(sourceRecord(item));
        if (!result.ok) throw Error(result.error);
        const copy = addImportedDocument(result.file);
        persist();
        openScript(copy);
    } catch (error) {
        addLog('Could not duplicate ' + item.name + ': ' + error.message, 'error');
    }
}
async function deleteWorkspaceFile(id) {
    const item = state.scripts.find((s) => s.id === id && !s.temporary && !s.configFor);
    if (!item || fileOperations.has(id) || movingFiles.has(id)) return;
    fileOperations.add(id);
    cancelPending(id);
    try {
        const result = await window.catfoodDesktop.deleteFile({ id, dirty: item.dirty });
        if (!result.ok) throw Error(result.error);
        if (result.cancelled) return;
        const index = state.tabs.indexOf(id),
            wasActive = route === 'editor' && state.active === id;
        state.tabs = state.tabs.filter((value) => value !== id);
        state.pinnedTabs = state.pinnedTabs.filter((value) => value !== id);
        delete state.editorViews[id];
        state.scripts = state.scripts.filter((s) => s.id !== id);
        state.recent = state.recent.filter((value) => value !== id);
        state.closedTabs = state.closedTabs.filter((value) => value !== id);
        state.autoruns = state.autoruns.filter((a) => a.scriptId !== id);
        state.explorerOrder = Object.fromEntries(
            Object.entries(state.explorerOrder).map(([key, ids]) => [
                key,
                ids.filter((value) => value !== id),
            ]),
        );
        externalChanges.delete(id);
        dismissedExternalChanges.delete(id);
        checks.delete(id);
        problems = problems.filter((p) => p.id !== id);
        if (wasActive) {
            if (state.tabs.length) openScript(state.tabs[Math.max(0, index - 1)]);
            else {
                editor.setModel(null);
                setRoute('home');
            }
        }
        const model = models.get(id);
        models.delete(id);
        if (model) {
            if (editor.getModel() === model) editor.setModel(null);
            setTimeout(() => model.dispose(), 300);
        }
        persist();
        renderFiles();
        renderTabs();
        renderPanel();
        updateStatus();
        if (route === 'home') renderHome();
        addLog('Moved ' + item.name + ' to the Recycle Bin', 'success');
    } catch (error) {
        addLog('Could not delete ' + item.name + ': ' + error.message, 'error');
    } finally {
        fileOperations.delete(id);
        if (state.scripts.includes(item) && item.dirty) scheduleDraft(item);
    }
}
const externalKey = (change) =>
    change ? change.state + ':' + (change.digest || change.error || '') : '';
let inspectingFiles = false,
    inspectionOffset = 0;
async function inspectExternalChanges() {
    if (inspectingFiles) return;
    const files = state.scripts.filter(
        (s) => !s.temporary && !fileOperations.has(s.id) && !movingFiles.has(s.id),
    );
    if (!files.length) return;
    inspectingFiles = true;
    const chunk = files.slice(inspectionOffset, inspectionOffset + 200);
    inspectionOffset = inspectionOffset + 200 >= files.length ? 0 : inspectionOffset + 200;
    try {
        const result = await window.catfoodDesktop.inspectFiles(
            chunk.map((s) => ({ id: s.id, configFor: s.configFor })),
        );
        if (!result.ok) return;
        let changed = false;
        for (const observed of result.changes) {
            if (!state.scripts.some((s) => s.id === observed.id) || fileOperations.has(observed.id))
                continue;
            const previous = externalChanges.get(observed.id);
            if (['modified', 'missing', 'error'].includes(observed.state)) {
                externalChanges.set(observed.id, observed);
                if (externalKey(previous) !== externalKey(observed)) {
                    dismissedExternalChanges.delete(observed.id);
                    changed = true;
                }
            } else if (previous) {
                externalChanges.delete(observed.id);
                dismissedExternalChanges.delete(observed.id);
                changed = true;
            }
        }
        if (changed) {
            renderFiles();
            updateExternalNotice();
        }
    } finally {
        inspectingFiles = false;
    }
}
function updateExternalNotice() {
    const item = route === 'editor' ? script() : null,
        change = item && externalChanges.get(item.id),
        notice = $('#external-change');
    const visible = Boolean(
        change && dismissedExternalChanges.get(item.id) !== externalKey(change),
    );
    if (notice.hidden === visible) {
        notice.hidden = !visible;
        requestAnimationFrame(layoutEditor);
    }
    if (!visible) return;
    $('#external-change-label').textContent =
        change.state === 'modified'
            ? 'File changed outside Catfood.'
            : change.state === 'missing'
              ? 'File was removed outside Catfood.'
              : change.error || 'Could not read the file on disk.';
    $('#external-reload').hidden = change.state !== 'modified';
}
async function reloadWorkspaceFile(id) {
    const item = state.scripts.find((s) => s.id === id),
        change = externalChanges.get(id);
    if (!item || change?.state !== 'modified' || fileOperations.has(id)) return;
    fileOperations.add(id);
    cancelPending(id);
    const before = item.content;
    try {
        const result = await window.catfoodDesktop.reloadFile({
            id,
            configFor: item.configFor,
            digest: change.digest,
            dirty: item.dirty,
        });
        if (!result.ok) throw Error(result.error);
        if (result.cancelled) return;
        if (item.content !== before)
            throw Error('The editor changed during reload; the current draft was retained.');
        reloadingIds.add(id);
        modelFor(item).setValue(result.file.content);
        reloadingIds.delete(id);
        item.content = result.file.content;
        item.dirty = false;
        item.updated = Date.now();
        if (item.configFor) {
            try {
                const parsed = JSON.parse(item.content);
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
                    throw Error('Invalid configuration');
                state.configs[item.configFor] = item.content;
                delete state.configDrafts[item.configFor];
            } catch {
                state.configDrafts[item.configFor] = item.content;
            }
        }
        externalChanges.delete(id);
        dismissedExternalChanges.delete(id);
        persist();
        checkScript(item, false);
        renderFiles();
        renderTabs();
        updateStatus();
    } catch (error) {
        addLog('Could not reload ' + item.name + ': ' + error.message, 'error');
    } finally {
        reloadingIds.delete(id);
        fileOperations.delete(id);
        if (item.dirty) scheduleDraft(item);
        void inspectExternalChanges();
    }
}
$('#external-reload').addEventListener('click', () => void reloadWorkspaceFile(state.active));
$('#external-dismiss').addEventListener('click', () => {
    const change = externalChanges.get(state.active);
    if (change) dismissedExternalChanges.set(state.active, externalKey(change));
    updateExternalNotice();
});
setInterval(() => void inspectExternalChanges(), 3500);
async function moveWorkspaceFile(id, parent, anchor = null, after = false) {
    const item = state.scripts.find((f) => f.id === id && !f.temporary && !f.configFor);
    if (
        !item ||
        movingFiles.has(id) ||
        (item.folderId ?? null) === parent ||
        (parent !== null && !state.folders.some((f) => f.id === parent))
    )
        return false;
    const name = item.name.toLowerCase();
    if (
        state.scripts.some(
            (f) =>
                f.id !== id &&
                !f.temporary &&
                !f.configFor &&
                (f.folderId ?? null) === parent &&
                f.name.toLowerCase() === name,
        ) ||
        state.folders.some((f) => (f.parentId ?? null) === parent && f.name.toLowerCase() === name)
    ) {
        addLog(
            'Could not move ' + item.name + ': a file or folder already has that name.',
            'error',
        );
        return false;
    }
    cancelPending(id);
    movingFiles.add(id);
    const snapshot = {
        id,
        parts: [...folderPath(parent).split('/').filter(Boolean), item.name],
        content: item.content,
    };
    let moved = false;
    try {
        const result = await window.catfoodDesktop.saveSource(snapshot);
        if (!result.ok) throw Error(result.error);
        item.folderId = parent;
        item.dirty = item.content !== snapshot.content;
        const key = treeOrderKey(parent),
            order = Object.fromEntries(
                Object.entries(state.explorerOrder).map(([key, ids]) => [
                    key,
                    ids.filter((value) => value !== id),
                ]),
            );
        if (order[key]) order[key].push(id);
        state.explorerOrder = order;
        if (anchor) {
            const ids = treeChildren(parent).map(({ item }) => item.id);
            state.explorerOrder[key] = reordered(ids, id, anchor, after);
        }
        expandAncestors(parent);
        if (state.active === id) selectedFolder = parent;
        if (!persist()) {
            item.dirty = true;
            addLog('File moved, but workspace storage is unavailable.', 'error');
        } else addLog('Moved ' + item.name + ' to ' + (folderPath(parent) || 'Scripts'), 'success');
        moved = true;
    } catch (error) {
        addLog('Could not move ' + item.name + ': ' + error.message, 'error');
    } finally {
        movingFiles.delete(id);
        if (item.dirty) scheduleDraft(item);
        renderFiles();
        renderTabs();
        updateStatus();
        if (route === 'home') renderHome();
    }
    return moved;
}
function canMoveFolder(id, parent) {
    return canMoveFolderInTree(state.folders, state.scripts, id, parent);
}
function pathParts(id) {
    return folderPath(id).split('/').filter(Boolean);
}
async function moveWorkspaceFolder(id, parent, anchor = null, after = false) {
    if (!canMoveFolder(id, parent) || movingFiles.size || fileOperations.size) return false;
    const folder = state.folders.find((f) => f.id === id),
        from = pathParts(id),
        to = [...pathParts(parent), folder.name];
    const folderIndex = createFolderIndex(state.folders);
    const affected = state.scripts.filter(
        (item) => !item.temporary && !item.configFor && folderIndex.isWithin(item.folderId, id),
    );
    for (const item of affected) {
        cancelPending(item.id);
        movingFiles.add(item.id);
    }
    movingFiles.add(id);
    const previousParent = folder.parentId ?? null,
        previousOrder = state.explorerOrder,
        previousSelection = selectedFolder;
    try {
        const result = await window.catfoodDesktop.moveFolder({ from, to });
        if (!result.ok) throw Error(result.error);
        folder.parentId = parent;
        const key = treeOrderKey(parent),
            order = Object.fromEntries(
                Object.entries(previousOrder).map(([k, ids]) => [
                    k,
                    ids.filter((value) => value !== id),
                ]),
            );
        if (order[key]) order[key].push(id);
        state.explorerOrder = order;
        if (anchor)
            state.explorerOrder[key] = reordered(
                treeChildren(parent).map(({ item }) => item.id),
                id,
                anchor,
                after,
            );
        expandAncestors(parent);
        selectedFolder = id;
        if (!persist()) {
            const rollback = await window.catfoodDesktop.moveFolder({ from: to, to: from });
            if (rollback.ok) {
                folder.parentId = previousParent;
                state.explorerOrder = previousOrder;
                selectedFolder = previousSelection;
                throw Error('Workspace storage is unavailable; move was reverted.');
            }
            addLog(
                'Folder moved, but workspace storage could not be saved. Files remain in ' +
                    to.join('/') +
                    '.',
                'error',
            );
        } else
            addLog('Moved ' + folder.name + ' to ' + (folderPath(parent) || 'Scripts'), 'success');
        return true;
    } catch (error) {
        addLog('Could not move ' + folder.name + ': ' + error.message, 'error');
        return false;
    } finally {
        movingFiles.delete(id);
        for (const item of affected) {
            movingFiles.delete(item.id);
            if (item.dirty) scheduleDraft(item);
        }
        renderFiles();
        renderTabs();
        updateStatus();
        if (route === 'home') renderHome();
        void inspectExternalChanges();
    }
}
async function revealScript(id) {
    const item = state.scripts.find((s) => s.id === id);
    if (!item || item.temporary) return;
    try {
        const result = item.configFor
            ? await window.catfoodDesktop.revealConfig({
                  scriptId: item.configFor,
                  content: state.configs[item.configFor] ?? '{}',
              })
            : await window.catfoodDesktop.revealSource(sourceRecord(item));
        if (!result.ok) throw Error(result.error);
    } catch (error) {
        addLog('Could not open in Explorer: ' + error.message, 'error');
    }
}

function checkScript(item = script(), report = true) {
    const model = modelFor(item),
        start = performance.now();
    problems = problems.filter((p) => p.id !== item.id);
    try {
        if (isJson(item)) {
            const value = JSON.parse(model.getValue());
            if (item.configFor && (!value || typeof value !== 'object' || Array.isArray(value)))
                throw Error('Configuration must be a JSON object');
        } else luaparse.parse(model.getValue(), { luaVersion: 'LuaJIT', locations: true });
        monaco.editor.setModelMarkers(model, 'local-check', []);
        checks.set(item.id, { success: true, elapsed: performance.now() - start });
        if (report)
            addLog(
                `Checked ${item.name} ? syntax passed (${isJson(item) ? 'JSON' : 'LuaJIT 5.1 grammar'})`,
                'success',
            );
        else renderPanel();
        return true;
    } catch (error) {
        const message = String(error.message || error);
        const offset = isJson(item)
            ? (/position (\d+)/i.exec(message)?.[1] ??
              (/end of JSON/i.test(message) ? model.getValueLength() : 0))
            : null;
        const location = offset === null ? null : model.getPositionAt(Number(offset));
        const line =
                location?.lineNumber ??
                Math.max(1, Math.min(error.line || 1, model.getLineCount())),
            col =
                location?.column ??
                Math.max(1, Math.min((error.column ?? 0) + 1, model.getLineMaxColumn(line)));
        problems.push({ id: item.id, name: item.name, line, col, message });
        monaco.editor.setModelMarkers(model, 'local-check', [
            {
                startLineNumber: line,
                endLineNumber: line,
                startColumn: col,
                endColumn: Math.min(col + 1, model.getLineMaxColumn(line)),
                message,
                severity: monaco.MarkerSeverity.Error,
            },
        ]);
        checks.set(item.id, { success: false, elapsed: performance.now() - start });
        if (report) addLog(`Check failed ? ${item.name}: ${message}`, 'error');
        else renderPanel();
        return false;
    }
}
async function saveAndCheck() {
    const item = script();
    if (state.prefs.formatOnSave) formatDocument();
    cancelPending(item.id);
    if (item.temporary) {
        await saveAsScript(item.id, true);
        return;
    }
    await saveScript(item, true);
    checkScript(item, true);
}

function cancelPanelSwitch() {
    for (const animation of $('#panel-body').getAnimations()) animation.cancel();
}
function selectPanel(next) {
    if (next === panel) return;
    const direction =
        state.prefs.panelOrder.indexOf(next) > state.prefs.panelOrder.indexOf(panel) ? 1 : -1;
    cancelPanelSwitch();
    panel = next;
    renderPanel();
    if (collapsed || $('#output-panel').classList.contains('animating') || reduceMotion()) return;
    $('#panel-body').animate(
        [
            {
                transform: 'translateX(' + direction * 10 + 'px)',
                filter: 'blur(1.25px)',
                opacity: 0.66,
            },
            { transform: 'translateX(0)', filter: 'blur(0px)', opacity: 1 },
        ],
        { duration: 180, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
}
let panelTabSignature = '',
    problemStatusSignature = '',
    renderedPanelContent = null;
const debugBreakpoints = new Map();
let localDebug = { status: 'idle', locals: [] },
    debugRevision = 0;
let localDebugSnapshot = null,
    snapshotLoading = false,
    snapshotError = '';
const debugDecorations = editor.createDecorationsCollection();
const debugging = () => ['starting', 'running', 'paused', 'stopping'].includes(localDebug.status);
function debugDocument() {
    const item = script(),
        model = editor.getModel();
    if (route !== 'editor' || !item || isJson(item) || !model) return null;
    return { item, model, version: model.getVersionId() };
}
function breakpointLines(doc) {
    const saved = doc && debugBreakpoints.get(doc.item.id);
    return saved && saved.version === doc.version ? saved.lines : [];
}
function refreshDebugDecorations() {
    const doc = debugDocument();
    if (!doc) {
        debugDecorations.clear();
        return;
    }
    const marks = breakpointLines(doc).map((line) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: { isWholeLine: true, linesDecorationsClassName: 'local-debug-breakpoint' },
    }));
    if (
        localDebug.status === 'paused' &&
        localDebug.id === doc.item.id &&
        localDebug.version === doc.version
    ) {
        marks.push({
            range: new monaco.Range(localDebug.line, 1, localDebug.line, 1),
            options: { isWholeLine: true, className: 'local-debug-current' },
        });
    }
    debugDecorations.set(marks);
}
function debugPanel(doc) {
    const busy = debugging(),
        paused = localDebug.status === 'paused',
        lines = breakpointLines(doc);
    const status =
        localDebug.status === 'idle'
            ? 'Local Lua debugger'
            : localDebug.status === 'paused'
              ? `Paused · ${localDebug.name}:${localDebug.line}`
              : `${localDebug.status[0].toUpperCase() + localDebug.status.slice(1)} · ${localDebug.name || 'Local Lua'}`;
    const snapshotLabel = localDebugSnapshot
        ? `${localDebugSnapshot.player.name} · ${new Date(localDebugSnapshot.captured_at).toLocaleString()} (captured data)`
        : 'No Minecraft snapshot loaded';
    return `<section class="local-debug-panel" aria-label="Local Lua debugger"><div class="local-debug-toolbar"><strong>${esc(status)}</strong><button data-local-debug="start" ${!doc || busy || snapshotLoading ? 'disabled' : ''}>Debug</button><button data-local-debug="breakpoint" ${!doc || busy ? 'disabled' : ''}>Toggle breakpoint</button><button data-local-debug="step" ${paused ? '' : 'disabled'}>Step in</button><button data-local-debug="next" ${paused ? '' : 'disabled'}>Step over</button><button data-local-debug="continue" ${paused ? '' : 'disabled'}>Continue</button><button data-local-debug="stop" ${busy ? '' : 'disabled'}>Stop</button></div><div class="local-debug-detail"><span>Breakpoints: ${lines.length ? lines.join(', ') : 'none'}${busy ? ' (fixed for this run)' : ''}</span>${localDebug.message ? `<span class="local-debug-message">${esc(localDebug.message)}</span>` : ''}</div><div class="local-debug-toolbar local-debug-snapshot"><button data-local-debug="load-snapshot" ${busy || snapshotLoading ? 'disabled' : ''}>Load snapshot</button><button data-local-debug="clear-snapshot" ${busy || snapshotLoading || !localDebugSnapshot ? 'disabled' : ''}>Clear snapshot</button><span>${esc(snapshotLoading ? 'Loading snapshot…' : snapshotLabel)}</span>${snapshotError ? `<span class="local-debug-message">${esc(snapshotError)}</span>` : ''}</div>${paused ? `<div class="local-debug-locals"><b>Locals</b>${localDebug.locals.length ? localDebug.locals.map((v) => `<span><code>${esc(v.name)}</code> = ${esc(v.value)}</span>`).join('') : '<span>No locals yet</span>'}</div>` : ''}</section>`;
}
function updateLocalDebug(update) {
    localDebug = { ...localDebug, ...update };
    debugRevision++;
    renderPanel();
}
async function localDebugAction(action) {
    const doc = debugDocument();
    if (action === 'load-snapshot' && !debugging() && !snapshotLoading) {
        snapshotLoading = true;
        snapshotError = '';
        debugRevision++;
        renderPanel();
        const result = await window.catfoodDesktop
            .loadForgeSnapshot()
            .catch((error) => ({ ok: false, error: error.message }));
        snapshotLoading = false;
        if (result.ok) localDebugSnapshot = result.snapshot;
        else if (!result.cancelled) snapshotError = result.error;
        debugRevision++;
        renderPanel();
        return;
    }
    if (action === 'clear-snapshot' && !debugging() && !snapshotLoading) {
        localDebugSnapshot = null;
        snapshotError = '';
        debugRevision++;
        renderPanel();
        return;
    }
    if (action === 'breakpoint' && doc && !debugging()) {
        const line = editor.getPosition()?.lineNumber || 1,
            lines = new Set(breakpointLines(doc));
        if (lines.has(line)) lines.delete(line);
        else lines.add(line);
        debugBreakpoints.set(doc.item.id, {
            version: doc.version,
            lines: [...lines].sort((a, b) => a - b),
        });
        debugRevision++;
        renderPanel();
        return;
    }
    if (action === 'start' && doc && !debugging() && !snapshotLoading) {
        localDebug = {
            status: 'starting',
            id: doc.item.id,
            name: doc.item.name,
            version: doc.version,
            locals: [],
            message: '',
        };
        debugRevision++;
        renderPanel();
        const result = await window.catfoodDesktop
            .startLocalDebug({
                source: doc.model.getValue(),
                breakpoints: breakpointLines(doc),
                snapshot: localDebugSnapshot,
            })
            .catch((error) => ({ ok: false, error: error.message }));
        if (!result.ok) updateLocalDebug({ status: 'error', message: result.error });
        return;
    }
    if (action === 'stop' && debugging()) {
        updateLocalDebug({ status: 'stopping' });
        const result = await window.catfoodDesktop
            .stopLocalDebug()
            .catch((error) => ({ ok: false, error: error.message }));
        if (!result.ok) updateLocalDebug({ status: 'error', message: result.error });
        return;
    }
    if (['step', 'next', 'continue'].includes(action) && localDebug.status === 'paused') {
        updateLocalDebug({ status: 'running', locals: [], message: '' });
        const result = await window.catfoodDesktop
            .localDebugCommand(action)
            .catch((error) => ({ ok: false, error: error.message }));
        if (!result.ok) updateLocalDebug({ status: 'error', message: result.error });
    }
}
window.catfoodDesktop.onLocalDebugEvent((event) => {
    if (event.type === 'paused') {
        updateLocalDebug({ status: 'paused', line: event.line, locals: event.locals, message: '' });
        const doc = debugDocument();
        if (doc?.item.id === localDebug.id && doc.version === localDebug.version) {
            editor.setPosition({ lineNumber: event.line, column: 1 });
            editor.revealLineInCenter(event.line);
        }
    } else if (event.type === 'output') addLog(`Local debug: ${event.message}`);
    else if (['finished', 'stopped', 'error'].includes(event.type)) {
        updateLocalDebug({ status: event.type, locals: [], message: event.message || '' });
        if (event.message) addLog(`Local debug: ${event.message}`, 'error');
    }
});
function renderPanelTabs() {
    const signature = state.prefs.panelOrder.join(',') + '|' + panel;
    if (signature === panelTabSignature) return;
    panelTabSignature = signature;
    $('#panel-tabs').innerHTML = state.prefs.panelOrder
        .map(
            (key) =>
                `<button draggable="true" class="panel-tab ${panel === key ? 'active' : ''}" data-panel="${key}">${key[0].toUpperCase() + key.slice(1)}</button>`,
        )
        .join('');
}
function updateProblemStatus() {
    const waiting = pending.size > 0,
        signature = `${waiting}|${problems.length}`;
    if (signature === problemStatusSignature) return;
    problemStatusSignature = signature;
    $('#footer-problems').innerHTML =
        `${icon('warning')} ${waiting ? 'Checking...' : problems.length + ' ' + (problems.length === 1 ? 'problem' : 'problems')}`;
    $('#footer-problems').classList.toggle('has-problems', problems.length > 0);
}
const CONSOLE_SCROLL_THRESHOLD = 12;
const COPY_FEEDBACK_MS = 750;
function visibleConsoleLogs() {
    return filterConsoleLogs(logs, consoleFilter);
}
function consoleRow({ log, index }) {
    const contents = `<time>${esc(log.time)}</time><i></i><span>${esc(log.message)}</span>`;
    if (!log.source) return `<div class="log-line ${esc(log.kind)}">${contents}</div>`;
    return `<button type="button" class="log-line log-source ${esc(log.kind)}" data-log-source="${index}" aria-description="Go to line ${esc(log.source.line)}">${contents}</button>`;
}
function renderConsolePanel() {
    const entries = visibleConsoleLogs();
    $('#console-copy').disabled = !entries.length;
    $('#console-clear').disabled = !logs.length;
    const previous = renderedPanelContent;
    if (
        previous?.panel === 'console' &&
        previous.filter === consoleFilter &&
        previous.total === logs.length &&
        sameConsoleEntries(entries, previous.entries)
    )
        return;

    renderedPanelContent = { panel: 'console', filter: consoleFilter, total: logs.length, entries };
    const previousList = $('#panel-body .log-list');
    const atBottom =
        !previousList ||
        previousList.scrollHeight - previousList.scrollTop - previousList.clientHeight <
            CONSOLE_SCROLL_THRESHOLD;
    const scrollTop = previousList?.scrollTop || 0;
    const emptyMessage = logs.length ? 'No matching output' : 'No output yet';
    $('#panel-body').innerHTML = entries.length
        ? `<div class="log-list">${entries.map(consoleRow).join('')}</div>`
        : `<div class="empty-panel console-empty">${icon('terminal')}<span>${emptyMessage}</span></div>`;
    const list = $('#panel-body .log-list');
    if (list) list.scrollTop = atBottom ? list.scrollHeight : scrollTop;
}
function renderProblemsPanel() {
    const doc = debugDocument();
    const debugSignature = `${debugRevision}|${doc?.item.id}|${doc?.version}`;
    renderScriptProfiling();
    const previous = renderedPanelContent;
    if (
        previous?.panel === 'problems' &&
        previous.source === problems &&
        previous.total === problems.length &&
        previous.debugSignature === debugSignature
    )
        return;
    renderedPanelContent = {
        panel: 'problems',
        source: problems,
        total: problems.length,
        debugSignature,
    };
    const rows = problems
        .map(
            (problem, index) =>
                `<button class="problem-row" data-problem="${index}">${icon('warning')}<span>${esc(problem.message)}</span><small>${esc(problem.name)}:${esc(problem.line)}:${esc(problem.col)}</small></button>`,
        )
        .join('');
    const content = rows
        ? `<div class="problem-list">${rows}</div>`
        : `<div class="empty-panel console-empty">${icon('check')}<span>No reported problems</span></div>`;
    $('#panel-body').innerHTML =
        `<div class="problem-debug-view">${debugPanel(doc)}<div id="script-profiling"></div>${content}</div>`;
    renderScriptProfiling(true);
}
function renderPanel() {
    renderPanelTabs();
    refreshDebugDecorations();
    const outputPanel = $('#output-panel');
    const animating = outputPanel.classList.contains('animating');
    const resizeDisabled = collapsed || animating;
    const resizeHandle = $('#panel-resize');
    resizeHandle.classList.toggle('disabled', resizeDisabled);
    resizeHandle.setAttribute('aria-disabled', String(resizeDisabled));
    resizeHandle.tabIndex = resizeDisabled ? -1 : 0;
    $('#panel-body').hidden = collapsed && !animating;
    outputPanel.classList.toggle('collapsed', collapsed);
    $('#collapse-panel').setAttribute('aria-expanded', String(!collapsed));
    $('#collapse-panel').setAttribute(
        'aria-label',
        collapsed ? 'Expand console' : 'Collapse console',
    );
    applyDockHeight();
    updateProblemStatus();
    $('#console-tools').hidden = panel !== 'console' || collapsed;
    if (panel === 'console') renderConsolePanel();
    else renderProblemsPanel();
}
$('#console-filter').addEventListener('change', () => {
    consoleFilter = $('#console-filter').value;
    renderPanel();
});
$('#console-clear').addEventListener('click', () => {
    logs = [];
    renderPanel();
});
let consoleCopyTimer = null;
$('#console-copy').addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(formatConsoleText(visibleConsoleLogs()));
        const button = $('#console-copy');
        button.innerHTML = icon('check');
        clearTimeout(consoleCopyTimer);
        consoleCopyTimer = setTimeout(() => {
            button.innerHTML = icon('copy');
        }, COPY_FEEDBACK_MS);
    } catch (error) {
        addLog('Copy failed: ' + error.message, 'error');
    }
});
$('#panel-body').addEventListener('click', (event) => {
    const debugButton = event.target.closest('[data-local-debug]');
    if (debugButton) {
        void localDebugAction(debugButton.dataset.localDebug);
        return;
    }
    const row = event.target.closest('[data-log-source]');
    if (!row) return;
    const source = logs[Number(row.dataset.logSource)]?.source;
    const item = source && state.scripts.find((item) => item.id === source.id);
    if (!item) {
        addLog('The script for this error is no longer in the workspace.', 'info');
        return;
    }
    const model = modelFor(item);
    if (model.getVersionId() !== source.version) {
        addLog(
            'This script changed after the run; the error line refers to the earlier version.',
            'info',
        );
        return;
    }
    openScript(item.id);
    editor.setPosition({ lineNumber: Math.min(source.line, model.getLineCount()), column: 1 });
    editor.revealLineInCenter(source.line);
    editor.focus();
});
function findRenameAnchor(task) {
    const scope = $(
        { tab: '#tabs', tree: '#file-list', recent: '#recent-list' }[task.origin] || '#tabs',
    );
    if (!scope) return null;
    const key = task.type === 'folder' ? 'folder' : 'file';
    return (
        [...scope.querySelectorAll('[data-' + key + ']')].find(
            (node) => node.dataset[key] === task.id,
        ) || null
    );
}
function positionInlineRename() {
    if (!nameTask?.inline) return false;
    const anchor = findRenameAnchor(nameTask),
        label = anchor?.querySelector('span');
    if (!label || !anchor.getClientRects().length || anchor.closest('[hidden]')) return false;
    if (nameTask.label !== label) {
        nameTask.label?.classList.remove('inline-name-active');
        nameTask.label = label;
        label.classList.add('inline-name-active');
    }
    const r = label.getBoundingClientRect(),
        row = anchor.getBoundingClientRect(),
        form = $('#inline-rename');
    form.style.left = Math.round(r.left - 2) + 'px';
    form.style.top = Math.round((row.top + row.bottom - 20) / 2) + 'px';
    form.style.width =
        Math.max(48, Math.min(Math.round(row.right - r.left - 3), Math.round(r.width + 4))) + 'px';
    return true;
}
function setRenameError(message = '') {
    const input = nameTask?.inline ? $('#inline-name-input') : $('#rename-input');
    const status = nameTask?.inline ? $('#inline-rename-error') : $('#rename-error');
    status.textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
}
function openInlineRename(type, id, anchor = null) {
    if (nameTask?.busy) return;
    const item =
        type === 'folder'
            ? state.folders.find((f) => f.id === id)
            : state.scripts.find((f) => f.id === id);
    if (!item || item.configFor) return;
    if (nameTask) closeRename(false);
    if (!anchor) {
        anchor = [
            ...document.querySelectorAll(
                '#tabs [data-file],#file-list [data-folder],#file-list [data-file],#recent-list [data-file]',
            ),
        ].find((node) => (node.dataset.file || node.dataset.folder) === id);
    }
    if (!anchor) return;
    const origin = anchor.closest('#tabs')
        ? 'tab'
        : anchor.closest('#recent-list')
          ? 'recent'
          : 'tree';
    nameTask = { type, id, inline: true, origin, label: null, busy: false };
    $('#inline-rename').hidden = false;
    if (!positionInlineRename()) {
        closeRename(false);
        return;
    }
    const field = $('#inline-name-input');
    field.value = item.name;
    field.readOnly = false;
    field.setAttribute('aria-label', type === 'save' ? 'File name' : 'Rename');
    setRenameError();
    field.focus({ preventScroll: true });
    field.setSelectionRange(
        0,
        type === 'folder' ? field.value.length : Math.max(0, item.name.lastIndexOf('.')),
    );
}
function openNameTask(type, id = null, parentId = null) {
    if (type === 'folder' || type === 'script') return openInlineRename(type, id);
    if (nameTask?.busy) return;
    if (nameTask) closeRename(false);
    const create = type === 'newFolder',
        item = create ? null : state.scripts.find((f) => f.id === id);
    if (!create && !item) return;
    nameTask = { type, id, parentId, busy: false };
    $('#rename-title').textContent = create
        ? 'New folder'
        : isJson(item)
          ? 'Save JSON file'
          : 'Save script';
    $('#rename-label').textContent = create ? 'Folder name' : 'File name';
    $('#rename-confirm').textContent = create ? 'Create' : 'Save';
    setRenameError();
    $('#rename-input').value = item?.name || '';
    $('#rename-modal').hidden = false;
    animatePopup($('#rename-modal section'));
    $('#rename-input').focus();
    $('#rename-input').setSelectionRange(
        0,
        create ? $('#rename-input').value.length : Math.max(0, item.name.lastIndexOf('.')),
    );
}
function openRename() {
    const hit = document.activeElement?.closest(
        '#file-list [data-folder],#file-list [data-file],#tabs [data-file],#recent-list [data-file]',
    );
    if (hit?.dataset.folder) return openInlineRename('folder', hit.dataset.folder, hit);
    if (hit?.dataset.file) {
        const item = state.scripts.find((s) => s.id === hit.dataset.file);
        if (item) return openInlineRename(item.temporary ? 'save' : 'script', item.id, hit);
    }
    if (route === 'editor' && script())
        openInlineRename(
            script().temporary ? 'save' : 'script',
            script().id,
            workspaceControl('#tabs', 'file', script().id),
        );
}
function closeRename(restoreFocus = true) {
    if (nameTask?.busy) return;
    const task = nameTask,
        anchor = task?.inline ? findRenameAnchor(task) : null;
    task?.label?.classList.remove('inline-name-active');
    $('#inline-rename').hidden = true;
    $('#rename-modal').hidden = true;
    nameTask = null;
    if (restoreFocus) {
        if (anchor?.isConnected) anchor.focus({ preventScroll: true });
        else if (route === 'editor') editor.focus();
    }
}
async function renameScript() {
    if (!nameTask || nameTask.busy) return;
    const task = nameTask,
        { type, id, parentId } = task,
        folder = type === 'folder' || type === 'newFolder',
        create = type === 'newFolder';
    if (movingFiles.has(id) || (folder && movingFiles.size)) {
        setRenameError('Wait for the current file move to finish.');
        return;
    }
    const item = create
        ? null
        : folder
          ? state.folders.find((x) => x.id === id)
          : state.scripts.find((x) => x.id === id);
    const input = task.inline ? $('#inline-name-input') : $('#rename-input');
    let name = input.value.trim();
    if (!folder && !/\.(?:lua|json)$/i.test(name)) name += isJson(item) ? '.json' : '.lua';
    const parent = create ? parentId : folder ? (item?.parentId ?? null) : (item?.folderId ?? null);
    const siblings = folder
        ? state.folders.filter((x) => (x.parentId ?? null) === parent)
        : state.scripts.filter(
              (x) => !x.temporary && !x.configFor && (x.folderId ?? null) === parent,
          );
    if (
        !/^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,94}$/.test(name) ||
        /[ .]$/.test(name) ||
        /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ||
        (!folder && /^untitled-\d+\.(?:lua|json)$/i.test(name)) ||
        siblings.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())
    ) {
        setRenameError('Choose a unique saved filename or folder name.');
        return;
    }
    if (item && !item.temporary && name === item.name) {
        closeRename();
        return;
    }
    if (create) {
        if (folderPath(parent).split('/').filter(Boolean).length >= 16) {
            setRenameError('Folder nesting limit reached.');
            return;
        }
        const f = { id: 'folder-' + crypto.randomUUID(), name, parentId: parent, expanded: true };
        state.folders.push(f);
        if (!persist()) {
            state.folders.pop();
            setRenameError('Could not create folder.');
            return;
        }
        selectedFolder = f.id;
        expandAncestors(f.id);
        persist();
    } else if (folder) {
        if (!item) return;
        const previous = item.name;
        item.name = name;
        if (!persist()) {
            item.name = previous;
            setRenameError('Could not save the new name.');
            return;
        }
        for (const source of state.scripts.filter((s) => !s.temporary))
            void saveScript(source, false);
    } else {
        if (!item) return;
        cancelPending(item.id);
        task.busy = true;
        input.readOnly = true;
        $('#rename-confirm').disabled = true;
        try {
            const result = await window.catfoodDesktop.saveSource(sourceRecord(item, name));
            if (!result.ok) throw Error(result.error);
            item.name = name;
            const configDoc = state.scripts.find((s) => s.configFor === item.id);
            if (configDoc) configDoc.name = configName(item);
            if (isJson(item) && isPinned(item.id)) {
                state.pinnedTabs = state.pinnedTabs.filter((id) => id !== item.id);
                sortPinnedTabs();
            }
            monaco.editor.setModelLanguage(modelFor(item), isJson(item) ? 'json' : 'lua');
            item.temporary = false;
            item.dirty = false;
            item.updated = Date.now();
            if (!persist()) {
                item.dirty = true;
                throw Error('Source file saved, but workspace storage unavailable');
            }
            expandAncestors(item.folderId);
            checkScript(item, false);
        } catch (error) {
            setRenameError(error.message);
            return;
        } finally {
            task.busy = false;
            input.readOnly = false;
            $('#rename-confirm').disabled = false;
        }
    }
    renderFiles();
    renderTabs();
    updateStatus();
    if (route === 'home') renderHome();
    closeRename();
}
$('#inline-rename').addEventListener('submit', (event) => {
    event.preventDefault();
    void renameScript();
});
$('#inline-name-input').addEventListener('input', () => setRenameError());
document.addEventListener(
    'pointerdown',
    (event) => {
        if (nameTask?.inline && !event.target.closest('#inline-rename')) closeRename(false);
    },
    true,
);
window.addEventListener('resize', () => {
    if (nameTask?.inline) positionInlineRename();
});
document.addEventListener(
    'scroll',
    () => {
        if (nameTask?.inline) positionInlineRename();
    },
    true,
);

let menuTarget = null,
    menuAnchor = null;
function closeMenu(restoreFocus = false) {
    const menu = $('#tree-menu');
    for (const animation of menu.getAnimations()) animation.cancel();
    menu.hidden = true;
    menuTarget = null;
    if (restoreFocus && menuAnchor?.isConnected) menuAnchor.focus({ preventScroll: true });
    menuAnchor = null;
}
const contextIcons = {
    open: 'file',
    rename: 'rename',
    reveal: 'folderOpen',
    config: 'config',
    autorun: 'clock',
    removeAutorun: 'close',
    newFile: 'file',
    newJson: 'config',
    newFolder: 'folderPlus',
    save: 'save',
    close: 'close',
    closeOthers: 'files',
    closeAll: 'closeAll',
    pinTab: 'pin',
    duplicate: 'copy',
    deleteFile: 'trash',
    reloadFile: 'reload',
    history: 'clock',
};
function contextMenu(event) {
    const hit =
        event.target.closest('[data-file], [data-folder], [data-autorun]') ||
        event.target.closest('#tabs .tab')?.querySelector('[data-file]');
    if (!hit || !hit.closest('#file-list,#tabs,#recent-list,#autorun-list')) return;
    event.preventDefault();
    closeEditorMenu();
    closeMenu();
    menuAnchor = hit;
    menuTarget = hit.dataset.autorun
        ? { type: 'autorun', id: hit.dataset.autorun }
        : hit.dataset.folder
          ? { type: 'folder', id: hit.dataset.folder }
          : { type: 'script', id: hit.dataset.file };
    const item = state.scripts.find((s) => s.id === menuTarget.id),
        temporary = menuTarget.type === 'script' && item?.temporary;
    const existing = state.autoruns.some((a) => a.scriptId === menuTarget.id),
        json = isJson(item),
        tab = Boolean(hit.closest('#tabs'));
    let groups;
    if (menuTarget.type === 'autorun')
        groups = [
            [
                ['open', 'Open script'],
                ['autorun', 'Edit conditions'],
            ],
            [['removeAutorun', 'Remove from Autoruns']],
        ];
    else if (menuTarget.type === 'folder')
        groups = [
            [
                ['newFile', 'New Lua script'],
                ['newJson', 'New JSON file'],
                ['newFolder', 'New folder'],
            ],
            [['rename', 'Rename']],
        ];
    else if (item?.configFor)
        groups = [
            [
                ['open', 'Open'],
                ['reveal', 'Open in Explorer'],
            ],
        ];
    else if (temporary)
        groups = [
            [
                ['save', 'Save as...'],
                ['duplicate', 'Duplicate'],
            ],
        ];
    else
        groups = [
            [
                ['open', 'Open'],
                ['rename', 'Rename'],
                ...(tab ? [['save', 'Save as...']] : []),
                ['reveal', 'Open in Explorer'],
                ['duplicate', 'Duplicate'],
            ],
            ...(json
                ? []
                : [
                      [
                          ['config', 'Edit configuration'],
                          ['autorun', existing ? 'Edit Autorun conditions' : 'Add to Autoruns'],
                      ],
                  ]),
        ];
    if (menuTarget.type === 'script' && item && !temporary)
        groups.push([['history', 'Local file history']]);
    if (
        menuTarget.type === 'script' &&
        item &&
        !temporary &&
        externalChanges.get(item.id)?.state === 'modified'
    )
        groups.push([['reloadFile', 'Reload from disk']]);
    if (menuTarget.type === 'script' && item && !temporary && !item.configFor)
        groups.push([['deleteFile', 'Delete file']]);
    if (menuTarget.type === 'script' && !json)
        groups.push([['pinTab', isPinned(menuTarget.id) ? 'Unpin tab' : 'Pin tab']]);
    if (tab)
        groups.push([
            ...(isPinned(menuTarget.id) ? [] : [['close', 'Close tab']]),
            ['closeOthers', 'Close other tabs'],
            ['closeAll', state.pinnedTabs.length ? 'Close unpinned tabs' : 'Close all tabs'],
        ]);
    const menu = $('#tree-menu');
    menu.innerHTML = groups
        .map((group) =>
            group
                .map(
                    ([action, label]) =>
                        `<button role="menuitem" data-context="${action}">${icon(contextIcons[action], ['config', 'newJson'].includes(action) ? 'json-file-icon' : '')}<span>${esc(label)}</span></button>`,
                )
                .join(''),
        )
        .join('<div class="menu-separator" role="separator"></div>');
    menu.hidden = false;
    if (event.clientX === 0 && event.clientY === 0) {
        const rect = hit.getBoundingClientRect();
        menu.style.left = Math.min(rect.left, innerWidth - menu.offsetWidth - 8) + 'px';
        menu.style.top = Math.min(rect.bottom, innerHeight - menu.offsetHeight - 8) + 'px';
        animatePopup(menu);
        menu.querySelector('button')?.focus({ preventScroll: true });
        return;
    }
    menu.style.left =
        Math.max(4, Math.min(event.clientX, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top =
        Math.max(4, Math.min(event.clientY, innerHeight - menu.offsetHeight - 8)) + 'px';
    animatePopup(menu);
}
$('#tree-menu').addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...$('#tree-menu').querySelectorAll('button')],
        current = buttons.indexOf(document.activeElement);
    const next =
        event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus({ preventScroll: true });
});
const editorMenu = $('#editor-menu');
editorMenu.tabIndex = -1;
const editorMenuCommands = {
    undo: 'undo',
    redo: 'redo',
    cut: 'editor.action.clipboardCutAction',
    copy: 'editor.action.clipboardCopyAction',
    paste: 'editor.action.clipboardPasteAction',
};
function closeEditorMenu(restoreFocus = false) {
    const menu = $('#editor-menu');
    if (menu.hidden) return;
    for (const animation of menu.getAnimations()) animation.cancel();
    menu.hidden = true;
    if (restoreFocus && route === 'editor') editor.focus();
}
function openEditorMenu(x, y, keyboard = false) {
    const model = editor.getModel();
    if (route !== 'editor' || !model) return;
    closeMenu();
    closeThemedSelect();
    closeEditorMenu();
    const groups = [
        [
            ['undo', 'Undo', 'undo', 'Ctrl+Z', !model.canUndo()],
            ['redo', 'Redo', 'redo', 'Ctrl+Y', !model.canRedo()],
        ],
        [
            ['cut', 'Cut', 'cut', 'Ctrl+X'],
            ['copy', 'Copy', 'copy', 'Ctrl+C'],
            ['paste', 'Paste', 'paste', 'Ctrl+V'],
        ],
        [['selectAll', 'Select all', 'selectAll', 'Ctrl+A']],
    ];
    editorMenu.innerHTML = groups
        .map((group) =>
            group
                .map(
                    ([action, label, glyph, key, disabled]) =>
                        `<button role="menuitem" data-editor-action="${action}" ${disabled ? 'disabled' : ''}>${icon(glyph)}<span>${label}</span>${key ? `<kbd>${esc(key)}</kbd>` : ''}</button>`,
                )
                .join(''),
        )
        .join('<div class="menu-separator" role="separator"></div>');
    editorMenu.hidden = false;
    editorMenu.style.left =
        Math.max(4, Math.min(x, innerWidth - editorMenu.offsetWidth - 8)) + 'px';
    editorMenu.style.top =
        Math.max(4, Math.min(y, innerHeight - editorMenu.offsetHeight - 8)) + 'px';
    animatePopup(editorMenu);
    (keyboard ? editorMenu.querySelector('button:not(:disabled)') : editorMenu)?.focus({
        preventScroll: true,
    });
}
function openEditorMenuAtCursor() {
    const pos = editor.getPosition(),
        rect = $('#code-editor').getBoundingClientRect(),
        point = pos && editor.getScrolledVisiblePosition(pos);
    openEditorMenu(
        rect.left + (point?.left || 12),
        rect.top + (point ? point.top + point.height : 12),
        true,
    );
}
$('#code-editor').addEventListener(
    'contextmenu',
    (event) => {
        if (
            route !== 'editor' ||
            event.target.closest(
                '#minimap-resize,.minimap,.scrollbar,.suggest-widget,.find-widget,.monaco-hover',
            )
        )
            return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.clientX && !event.clientY) {
            openEditorMenuAtCursor();
            return;
        }
        const position = editor.getTargetAtClientPoint(event.clientX, event.clientY)?.position;
        if (
            position &&
            !editor.getSelections()?.some((selection) => selection.containsPosition(position))
        )
            editor.setPosition(position);
        openEditorMenu(event.clientX, event.clientY);
    },
    true,
);
editorMenu.addEventListener('click', (event) => {
    const button = event.target.closest('[data-editor-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.editorAction;
    closeEditorMenu(true);
    if (action === 'selectAll') editor.setSelection(editor.getModel().getFullModelRange());
    else if (editorMenuCommands[action])
        editor.trigger('catfood-context-menu', editorMenuCommands[action], null);
});
editorMenu.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
        closeEditorMenu(true);
        event.preventDefault();
        return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...editorMenu.querySelectorAll('button:not(:disabled)')],
        current = buttons.indexOf(document.activeElement);
    const next =
        event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : current < 0
                ? event.key === 'ArrowDown'
                    ? 0
                    : buttons.length - 1
                : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) %
                  buttons.length;
    buttons[next]?.focus({ preventScroll: true });
});
document.addEventListener(
    'pointerdown',
    (event) => {
        if (!editorMenu.hidden && !editorMenu.contains(event.target)) closeEditorMenu();
    },
    true,
);
document.addEventListener(
    'wheel',
    (event) => {
        if (!editorMenu.hidden && !editorMenu.contains(event.target)) closeEditorMenu();
    },
    true,
);
window.addEventListener('resize', () => closeEditorMenu());
editor.onDidChangeModel(() => closeEditorMenu());
const editorFind = $('#editor-find'),
    findController = editor.getContribution('editor.contrib.findController'),
    findState = findController.getState();
function renderEditorFind() {
    const visible = findState.isRevealed && route === 'editor',
        wasHidden = editorFind.hidden;
    editorFind.hidden = !visible;
    if (!visible) return;
    const query = $('#editor-find-input'),
        replacement = $('#editor-replace-input');
    if (query.value !== findState.searchString) query.value = findState.searchString;
    if (replacement.value !== findState.replaceString) replacement.value = findState.replaceString;
    $('#editor-find-replace').hidden = !findState.isReplaceRevealed;
    $('#editor-find-toggle').setAttribute('aria-expanded', String(findState.isReplaceRevealed));
    for (const button of editorFind.querySelectorAll('[data-find-option]'))
        button.setAttribute('aria-pressed', String(Boolean(findState[button.dataset.findOption])));
    let invalid = false;
    if (findState.isRegex && findState.searchString) {
        try {
            new RegExp(findState.searchString);
        } catch {
            invalid = true;
        }
    }
    query.setAttribute('aria-invalid', String(invalid));
    const count = findState.matchesCount,
        position = findState.matchesPosition,
        enabled = !invalid && Boolean(findState.searchString) && count > 0;
    setStatusText(
        'editor-find-count',
        invalid
            ? 'Invalid regex'
            : !findState.searchString
              ? '—'
              : count
                ? position
                    ? `${position} / ${count}`
                    : `${count} matches`
                : '0 matches',
    );
    $('#editor-find-count').classList.toggle(
        'no-matches',
        invalid || (Boolean(findState.searchString) && !count),
    );
    for (const id of [
        'editor-find-prev',
        'editor-find-next',
        'editor-replace-one',
        'editor-replace-all',
    ])
        $('#' + id).disabled = !enabled;
    if (wasHidden) animatePopup(editorFind);
}
findState.onFindReplaceStateChange(renderEditorFind);
async function openEditorFind(replace = false) {
    if (route !== 'editor' || !editor.getModel()) return;
    closeEditorMenu();
    closeThemedSelect();
    closeColorPicker();
    if (!findState.isRevealed) {
        await findController.start(
            {
                forceRevealReplace: replace,
                seedSearchStringFromSelection: 'single',
                seedSearchStringFromNonEmptySelection: true,
                seedSearchStringFromGlobalClipboard: false,
                shouldFocus: 0,
                shouldAnimate: false,
                updateSearchScope: false,
                loop: true,
            },
            { isReplaceRevealed: replace },
        );
    } else findState.change({ isReplaceRevealed: replace }, false);
    renderEditorFind();
    const field =
        replace && findState.searchString ? $('#editor-replace-input') : $('#editor-find-input');
    field.focus({ preventScroll: true });
    field.select();
}
function closeEditorFind(focus = true) {
    if (!findState.isRevealed) return;
    findState.change({ isRevealed: false, searchScope: null }, false);
    editorFind.hidden = true;
    if (focus && route === 'editor') editor.focus();
}
$('#editor-find-input').addEventListener('input', (event) =>
    findState.change({ searchString: event.target.value }, true),
);
$('#editor-replace-input').addEventListener('input', (event) =>
    findState.change({ replaceString: event.target.value }, false),
);
$('#editor-find-toggle').addEventListener('click', () =>
    findState.change({ isReplaceRevealed: !findState.isReplaceRevealed }, false),
);
editorFind.addEventListener('click', (event) => {
    const option = event.target.closest('[data-find-option]');
    if (option)
        findState.change(
            { [option.dataset.findOption]: !findState[option.dataset.findOption] },
            true,
        );
});
$('#editor-find-prev').addEventListener('click', () => findController.moveToPrevMatch());
$('#editor-find-next').addEventListener('click', () => findController.moveToNextMatch());
$('#editor-replace-one').addEventListener('click', () => findController.replace());
$('#editor-replace-all').addEventListener('click', () => findController.replaceAll());
$('#editor-find-close').addEventListener('click', () => closeEditorFind());
editorFind.addEventListener('keydown', (event) => {
    if (event.key === 'F3' || (event.key === 'Enter' && event.target === $('#editor-find-input'))) {
        event.preventDefault();
        if (!$('#editor-find-next').disabled)
            event.shiftKey ? findController.moveToPrevMatch() : findController.moveToNextMatch();
    } else if (event.key === 'Enter' && event.target === $('#editor-replace-input')) {
        event.preventDefault();
        if (!$('#editor-replace-one').disabled) findController.replace();
    }
});
function applyDockHeight() {
    const dock = $('#output-panel');
    if (dock.classList.contains('animating')) return;
    dock.style.flexBasis = `${collapsed ? DOCK_COLLAPSED_HEIGHT : dockHeight()}px`;
    panelAngle = collapsed ? 180 : 0;
    const arrow = $('#collapse-panel .ui-icon');
    if (arrow) arrow.style.transform = `rotate(${panelAngle}deg)`;
}
function dockHeight() {
    return clampDockHeight(
        state.prefs.panelHeight || DOCK_DEFAULT_HEIGHT,
        $('#main-area').clientHeight,
    );
}
function resizeDock(height) {
    state.prefs.panelHeight = clampDockHeight(height, $('#main-area').clientHeight);
    applyDockHeight();
    layoutEditor();
}

let searchMode = 'files',
    historyVersions = [],
    historyDocument = null,
    historyNotice = '',
    searchGeneration = 0,
    renameTarget = null,
    referenceTarget = null;
function replaceEditorText(model, text, source) {
    if (model.getValue() === text) return false;
    editor.pushUndoStop();
    editor.executeEdits(source, [
        { range: model.getFullModelRange(), text, forceMoveMarkers: true },
    ]);
    editor.pushUndoStop();
    return true;
}
function formatDocument() {
    const model = editor.getModel();
    if (!model || route !== 'editor') return;
    const opts = model.getOptions(),
        formatter = model.getLanguageId() === 'json' ? formatJson : formatLua;
    const formatted = formatter(model.getValue(), opts.tabSize, opts.insertSpaces);
    if (formatted === null) {
        addLog('Could not format: invalid syntax or document exceeds formatting limits.', 'error');
        return;
    }
    replaceEditorText(model, formatted, 'format-document');
    editor.focus();
}
function outlineRows(model) {
    if (!model) return [];
    if (model.getLanguageId() === 'json') return [];
    const analysis = analyzeLua(model.getValue(), model.getValueLength()),
        rows = [];
    const add = (symbol, prefix = '') => {
        if (symbol.kind === 'parameter' || symbol.assignment || !symbol.location) return;
        rows.push({
            name: prefix + symbol.name,
            kind: symbol.kind,
            line: symbol.location.start.line,
            column: symbol.location.start.column + 1,
        });
        if (!symbol.inferredMembers)
            for (const [name, member] of symbol.members || [])
                add(member, prefix + symbol.name + '.');
    };
    for (const symbol of analysis.symbols) add(symbol);
    return rows.sort((a, b) => a.line - b.line || a.column - b.column).slice(0, 500);
}
function openReferences() {
    const model = editor.getModel(),
        position = editor.getPosition();
    if (!model || !position || model.getLanguageId() !== 'lua') return;
    const found = findReferences(model.getValue(), model.getOffsetAt(position));
    if (found.error) {
        addLog(found.error, 'error');
        return;
    }
    referenceTarget = {
        model,
        version: model.getVersionId(),
        name: found.name,
        rows: found.ranges.map((ref) => {
            const { lineNumber, column } = model.getPositionAt(ref.range[0]);
            return {
                lineNumber,
                column,
                declaration: ref.declaration,
                snippet: model.getLineContent(lineNumber).trim(),
            };
        }),
    };
    openSearch('references');
}
monaco.languages.registerReferenceProvider('lua', {
    provideReferences(model, position, context) {
        const found = findReferences(model.getValue(), model.getOffsetAt(position));
        if (found.error) return [];
        return found.ranges
            .filter((ref) => context.includeDeclaration || !ref.declaration)
            .map((ref) => ({
                uri: model.uri,
                range: monaco.Range.fromPositions(
                    model.getPositionAt(ref.range[0]),
                    model.getPositionAt(ref.range[1]),
                ),
            }));
    },
});
function openRenameSymbol() {
    const model = editor.getModel(),
        pos = editor.getPosition();
    if (!model || !pos || model.getLanguageId() !== 'lua') return;
    const offset = model.getOffsetAt(pos),
        result = renameLocal(model.getValue(), offset);
    if (result.error) {
        addLog(result.error, 'error');
        return;
    }
    renameTarget = { model, offset, version: model.getVersionId(), name: result.group.name };
    openSearch('renameSymbol');
    const input = $('#search-input');
    input.value = result.group.name;
    renderSearch();
    input.select();
}
async function openHistory(id = state.active) {
    const item = state.scripts.find((s) => s.id === id);
    if (!item || item.temporary) return;
    historyDocument = item;
    historyVersions = [];
    historyNotice = 'Loading history...';
    openSearch('history');
    const generation = searchGeneration;
    try {
        const response = await window.catfoodDesktop.fileHistory({
            id: item.id,
            configFor: item.configFor,
        });
        if (searchMode !== 'history' || generation !== searchGeneration) return;
        if (!response.ok) throw Error(response.error || 'Could not read history');
        historyVersions = response.versions;
        historyNotice = 'No previous saved versions yet.';
    } catch (error) {
        if (searchMode !== 'history' || generation !== searchGeneration) return;
        historyNotice = error.message;
    }
    renderSearch();
}
async function restoreHistory(key) {
    const item = historyDocument,
        generation = searchGeneration;
    if (!item) return;
    try {
        const response = await window.catfoodDesktop.historyVersion({
            id: item.id,
            configFor: item.configFor,
            key,
        });
        if (searchMode !== 'history' || generation !== searchGeneration) return;
        if (!response.ok) throw Error(response.error || 'Could not read version');
        if (!state.scripts.includes(item)) return;
        openScript(item.id);
        closeSearch();
        replaceEditorText(editor.getModel(), response.content, 'restore-local-history');
        editor.focus();
        addLog('Restored previous version of ' + item.name + ' (Undo to revert).');
    } catch (error) {
        if (searchMode !== 'history' || generation !== searchGeneration) return;
        historyNotice = error.message;
        historyVersions = [];
        renderSearch();
    }
}
function pickerRow(iconName, label, detail, attributes) {
    return `<button class="search-result" ${attributes}>${icon(iconName)}<span>${esc(label)}</span>${detail ? `<small class="picker-detail">${esc(detail)}</small>` : ''}</button>`;
}
function commandAvailable(id) {
    if (
        [
            'format',
            'outline',
            'renameSymbol',
            'references',
            'selectNext',
            'selectAllOccurrences',
            'history',
            'goToDefinition',
            'suggest',
            'goToLine',
            'save',
            'closeTab',
        ].includes(id) &&
        route !== 'editor'
    )
        return false;
    if (
        ['outline', 'renameSymbol', 'references'].includes(id) &&
        editor.getModel()?.getLanguageId() !== 'lua'
    )
        return false;
    if (id === 'history' && script()?.temporary) return false;
    return id !== 'commandPalette';
}
function openSearch(mode = 'files') {
    searchGeneration++;
    searchMode = mode;
    const modal = $('#search-modal'),
        input = $('#search-input');
    modal.hidden = false;
    input.value = '';
    input.placeholder =
        {
            content: 'Find in saved files...',
            commands: 'Type a command...',
            outline: 'Go to symbol...',
            history: 'Restore previous saved version...',
            renameSymbol: 'New symbol name...',
            references:
                'References to ' +
                (referenceTarget?.name || 'symbol') +
                ' (' +
                (referenceTarget?.rows.length || 0) +
                ')',
        }[mode] || 'Search your files...';
    modal.querySelector('section').setAttribute('aria-label', input.placeholder);
    renderSearch();
    animatePopup(modal.querySelector('section'));
    input.focus();
}
function closeSearch() {
    searchGeneration++;
    $('#search-modal').hidden = true;
    if (route === 'editor') editor.focus();
}
function renderSearch() {
    const query = $('#search-input').value.toLowerCase();
    const results = $('#search-results');
    if (searchMode === 'commands') {
        const commands = shortcutDefinitions.filter(
            ([id, label]) => commandAvailable(id) && label.toLowerCase().includes(query),
        );
        results.innerHTML =
            commands
                .map(([id, label]) =>
                    pickerRow(
                        'code',
                        label,
                        state.prefs.keybinds[id] || '',
                        `data-command="${esc(id)}"`,
                    ),
                )
                .join('') || '<p class="no-results">No matching commands.</p>';
        return;
    }
    if (searchMode === 'outline') {
        const rows = outlineRows(editor.getModel()).filter((row) =>
            row.name.toLowerCase().includes(query),
        );
        results.innerHTML =
            rows
                .map((row) =>
                    pickerRow(
                        row.kind === 'function' ? 'code' : 'file',
                        row.name,
                        'Ln ' + row.line,
                        `data-symbol-line="${row.line}" data-symbol-column="${row.column}"`,
                    ),
                )
                .join('') || '<p class="no-results">No matching declarations.</p>';
        return;
    }
    if (searchMode === 'history') {
        const rows = historyVersions.filter((v) =>
            new Date(v.time).toLocaleString().toLowerCase().includes(query),
        );
        results.innerHTML =
            rows
                .map((v) =>
                    pickerRow(
                        'clock',
                        new Date(v.time).toLocaleString(),
                        'Restore',
                        `data-version="${esc(v.key)}"`,
                    ),
                )
                .join('') ||
            `<p class="no-results">${esc(historyVersions.length ? 'No matching versions.' : historyNotice)}</p>`;
        return;
    }
    if (searchMode === 'references') {
        if (!referenceTarget || referenceTarget.model.getVersionId() !== referenceTarget.version) {
            results.innerHTML =
                '<p class="no-results">Document changed. Find references again.</p>';
            return;
        }
        const rows = referenceTarget.rows.filter((row) =>
            (row.snippet + ' ' + row.lineNumber + ':' + row.column).toLowerCase().includes(query),
        );
        results.innerHTML =
            rows
                .slice(0, 500)
                .map(
                    (row) =>
                        `<button class="search-result content-match" data-reference-line="${row.lineNumber}" data-reference-column="${row.column}">${icon(row.declaration ? 'code' : 'file')}<span><strong>${row.declaration ? 'Declaration' : 'Reference'} &middot; ${row.lineNumber}:${row.column}</strong><small>${esc(row.snippet.slice(0, 200))}</small></span>${icon('chevron')}</button>`,
                )
                .join('') || '<p class="no-results">No matching references.</p>';
        if (rows.length > 500)
            results.insertAdjacentHTML(
                'beforeend',
                `<p class="no-results">Showing 500 of ${rows.length} references. Refine the search.</p>`,
            );
        return;
    }
    if (searchMode === 'renameSymbol') {
        if (!renameTarget || renameTarget.model.getVersionId() !== renameTarget.version) {
            results.innerHTML =
                '<p class="no-results">The document changed. Reopen Rename symbol.</p>';
            return;
        }
        const newName = $('#search-input').value,
            result = renameLocal(renameTarget.model.getValue(), renameTarget.offset, newName);
        results.innerHTML = result.error
            ? `<p class="no-results">${esc(result.error)}</p>`
            : pickerRow(
                  'rename',
                  'Rename ' + result.group.name + ' to ' + newName,
                  result.edits.length + ' occurrence' + (result.edits.length === 1 ? '' : 's'),
                  'data-symbol-rename="true"',
              );
        return;
    }
    if (searchMode === 'files') {
        const matches = searchFileNames(state.scripts, query);
        results.innerHTML =
            matches
                .map(
                    (item) =>
                        `<button class="search-result" data-file="${esc(item.id)}">${fileIcon(item)}<span>${esc(item.name)}</span>${icon('chevron')}</button>`,
                )
                .join('') || '<p class="no-results">No matching files.</p>';
        return;
    }
    if (!query.trim()) {
        results.innerHTML = '<p class="no-results">Type to search saved files.</p>';
        return;
    }
    const matches = searchSavedFiles(state.scripts, query);
    results.innerHTML =
        matches
            .map(
                ({ item, line, column, snippet }) =>
                    `<button class="search-result content-match" data-file="${esc(item.id)}" data-search-line="${line}" data-search-column="${column}">${fileIcon(item)}<span><strong>${esc(item.name)}:${line}</strong><small>${esc(snippet)}</small></span>${icon('chevron')}</button>`,
            )
            .join('') || '<p class="no-results">No matches.</p>';
}
function openSearchResult(hit) {
    if (!hit) return;
    if (hit.dataset.command) {
        const command = hit.dataset.command;
        closeSearch();
        runShortcut(command);
        return;
    }
    if (hit.dataset.referenceLine && referenceTarget) {
        if (
            editor.getModel() !== referenceTarget.model ||
            referenceTarget.model.getVersionId() !== referenceTarget.version
        )
            return;
        const pos = {
            lineNumber: Number(hit.dataset.referenceLine),
            column: Number(hit.dataset.referenceColumn),
        };
        closeSearch();
        editor.setPosition(pos);
        editor.revealPositionInCenter(pos);
        return;
    }
    if (hit.dataset.symbolLine) {
        const pos = {
            lineNumber: Number(hit.dataset.symbolLine),
            column: Number(hit.dataset.symbolColumn),
        };
        closeSearch();
        editor.setPosition(pos);
        editor.revealPositionInCenter(pos);
        return;
    }
    if (hit.dataset.version) {
        void restoreHistory(hit.dataset.version);
        return;
    }
    if (hit.dataset.symbolRename && renameTarget) {
        const { model, offset, version } = renameTarget;
        if (editor.getModel() !== model || model.getVersionId() !== version) return;
        const result = renameLocal(model.getValue(), offset, $('#search-input').value);
        if (result.error) return;
        closeSearch();
        editor.pushUndoStop();
        editor.executeEdits(
            'rename-symbol',
            result.edits.map((edit) => ({
                range: monaco.Range.fromPositions(
                    model.getPositionAt(edit.range[0]),
                    model.getPositionAt(edit.range[1]),
                ),
                text: edit.text,
            })),
        );
        editor.pushUndoStop();
        editor.focus();
        return;
    }
    if (!hit.dataset.file) return;
    openScript(hit.dataset.file);
    closeSearch();
    if (hit.dataset.searchLine) {
        const position = {
            lineNumber: Number(hit.dataset.searchLine),
            column: Number(hit.dataset.searchColumn),
        };
        editor.setPosition(position);
        editor.revealPositionInCenter(position);
    }
}

function closeGotoLine() {
    $('#goto-line').hidden = true;
    $('#cursor').setAttribute('aria-expanded', 'false');
}
function openGotoLine() {
    if (route !== 'editor' || !editor.getModel()) return;
    closeSpacing();
    const field = $('#goto-position'),
        position = editor.getPosition();
    field.value = (position?.lineNumber || 1) + ':' + (position?.column || 1);
    $('#goto-error').textContent = '';
    field.removeAttribute('aria-invalid');
    $('#goto-line').hidden = false;
    $('#cursor').setAttribute('aria-expanded', 'true');
    field.focus();
    field.select();
}
$('#cursor').addEventListener('click', () => {
    if ($('#goto-line').hidden) openGotoLine();
    else closeGotoLine();
});
$('#goto-position').addEventListener('input', () => {
    $('#goto-error').textContent = '';
    $('#goto-position').removeAttribute('aria-invalid');
});
$('#goto-line').addEventListener('submit', (event) => {
    event.preventDefault();
    const field = $('#goto-position'),
        model = editor.getModel();
    const match = /^([0-9]+)(?::([0-9]+))?$/.exec(field.value.trim());
    const line = Number(match?.[1]),
        column = Number(match?.[2] ?? 1);
    if (
        !model ||
        !match ||
        line < 1 ||
        line > model.getLineCount() ||
        column < 1 ||
        column > model.getLineMaxColumn(line)
    ) {
        $('#goto-error').textContent = !match
            ? 'Enter line or line:column.'
            : line < 1 || line > model?.getLineCount()
              ? 'Line is out of range.'
              : 'Column is out of range.';
        field.setAttribute('aria-invalid', 'true');
        field.focus();
        return;
    }
    closeGotoLine();
    editor.setPosition({ lineNumber: line, column });
    editor.revealPositionInCenterIfOutsideViewport({ lineNumber: line, column });
    editor.focus();
});
document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.cursor-control')) closeGotoLine();
});
document.addEventListener('focusin', (event) => {
    if (!event.target.closest('.cursor-control')) closeGotoLine();
});
window.addEventListener('blur', closeGotoLine);
function closeSpacing() {
    $('#spaces-form').hidden = true;
    $('#spaces').setAttribute('aria-expanded', 'false');
}
function setSpacing(width) {
    if (!spacingChoices.includes(width)) return;
    state.prefs.tabSize = width;
    $('#indentation-size').value = String(width);
    syncThemedSelect($('#indentation-size'));
    editor.updateOptions({
        tabSize: width,
        indentSize: width,
        insertSpaces: state.prefs.indentStyle === 'spaces',
    });
    for (const model of models.values())
        model.updateOptions({
            tabSize: width,
            indentSize: width,
            insertSpaces: state.prefs.indentStyle === 'spaces',
        });
    persist();
    updateStatus();
    closeSpacing();
}
$('#spaces').addEventListener('click', () => {
    if (!$('#spaces-form').hidden) {
        closeSpacing();
        return;
    }
    const field = $('#spacing-value');
    field.value = String(state.prefs.tabSize);
    field.removeAttribute('aria-invalid');
    $('#spacing-error').textContent = '';
    $('#spaces-form').hidden = false;
    $('#spaces').setAttribute('aria-expanded', 'true');
    field.focus();
    field.select();
});
$('#spacing-value').addEventListener('input', () => {
    $('#spacing-value').removeAttribute('aria-invalid');
    $('#spacing-error').textContent = '';
});
$('#spaces-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const field = $('#spacing-value'),
        width = Number(field.value);
    if (!spacingChoices.includes(width)) {
        field.setAttribute('aria-invalid', 'true');
        $('#spacing-error').textContent = 'Enter a number from 1 to 8.';
        field.focus();
        return;
    }
    setSpacing(width);
    if (route === 'editor') editor.focus();
    else $('#spaces').focus();
});
document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.spacing-control')) closeSpacing();
});
document.addEventListener('focusin', (event) => {
    if (!event.target.closest('.spacing-control')) closeSpacing();
});
window.addEventListener('blur', closeSpacing);
const themedSelects = new Map();
let themedSelectActive = null;
function syncThemedSelect(select) {
    const entry = themedSelects.get(select);
    if (!entry) return;
    entry.trigger.querySelector('.select-label').textContent =
        select.selectedOptions[0]?.textContent || 'Select...';
    entry.trigger.disabled = select.disabled || !select.options.length;
}
function syncThemedSelects() {
    for (const select of themedSelects.keys()) syncThemedSelect(select);
}
function closeThemedSelect(restoreFocus = false) {
    const active = themedSelectActive,
        menu = $('#themed-select-menu');
    if (!active) return;
    for (const animation of menu.getAnimations()) animation.cancel();
    menu.hidden = true;
    active.trigger.setAttribute('aria-expanded', 'false');
    themedSelectActive = null;
    if (restoreFocus && active.trigger.isConnected) active.trigger.focus({ preventScroll: true });
}
function positionThemedSelect() {
    if (!themedSelectActive) return;
    const { trigger } = themedSelectActive,
        menu = $('#themed-select-menu'),
        rect = trigger.getBoundingClientRect();
    if (!trigger.getClientRects().length || trigger.closest('[hidden]')) {
        closeThemedSelect();
        return;
    }
    menu.style.minWidth = Math.round(rect.width) + 'px';
    const left = Math.max(4, Math.min(rect.left, innerWidth - menu.offsetWidth - 4));
    const top =
        rect.bottom + 4 + menu.offsetHeight <= innerHeight
            ? rect.bottom + 3
            : Math.max(4, rect.top - menu.offsetHeight - 3);
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
}
function openThemedSelect(select, keyboard = false) {
    const entry = themedSelects.get(select);
    if (!entry || entry.trigger.disabled) return;
    if (themedSelectActive?.select === select) {
        closeThemedSelect(true);
        return;
    }
    closeThemedSelect();
    closeMenu();
    themedSelectActive = { select, trigger: entry.trigger };
    const menu = $('#themed-select-menu');
    menu.setAttribute('aria-label', select.getAttribute('aria-label') || 'Options');
    menu.innerHTML = [...select.options]
        .map(
            (option) =>
                `<button type="button" role="option" data-select-value="${esc(option.value)}" aria-selected="${option.value === select.value}" ${option.disabled ? 'disabled' : ''}><span>${esc(option.textContent)}</span>${option.value === select.value ? icon('check') : ''}</button>`,
        )
        .join('');
    menu.hidden = false;
    entry.trigger.setAttribute('aria-expanded', 'true');
    positionThemedSelect();
    animatePopup(menu);
    if (keyboard)
        (
            menu.querySelector('[aria-selected="true"]') ||
            menu.querySelector('button:not(:disabled)')
        )?.focus({ preventScroll: true });
}
function initializeThemedSelects() {
    for (const select of document.querySelectorAll('select')) {
        const wrapper = document.createElement('div');
        wrapper.className = 'themed-select';
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'select-trigger';
        trigger.dataset.selectFor = select.id;
        trigger.setAttribute('aria-label', select.getAttribute('aria-label') || 'Select');
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.setAttribute('aria-controls', 'themed-select-menu');
        trigger.innerHTML = '<span class="select-label"></span>' + icon('down');
        select.before(wrapper);
        wrapper.append(select, trigger);
        select.hidden = true;
        themedSelects.set(select, { wrapper, trigger });
        syncThemedSelect(select);
        trigger.addEventListener('click', (event) => openThemedSelect(select, event.detail === 0));
        trigger.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                event.stopPropagation();
                openThemedSelect(select, true);
            }
        });
        select.addEventListener('change', () => syncThemedSelect(select));
    }
    $('#themed-select-menu').addEventListener('click', (event) => {
        const button = event.target.closest('[data-select-value]');
        if (!button || !themedSelectActive) return;
        const { select } = themedSelectActive;
        select.value = button.dataset.selectValue;
        closeThemedSelect(true);
        syncThemedSelect(select);
        select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    $('#themed-select-menu').addEventListener('keydown', (event) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const options = [...$('#themed-select-menu').querySelectorAll('button:not(:disabled)')],
            index = options.indexOf(document.activeElement);
        const next =
            event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? options.length - 1
                  : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) %
                    options.length;
        options[next]?.focus({ preventScroll: true });
    });
    document.addEventListener(
        'pointerdown',
        (event) => {
            if (
                themedSelectActive &&
                !event.target.closest('#themed-select-menu') &&
                !themedSelectActive.trigger.contains(event.target)
            )
                closeThemedSelect();
        },
        true,
    );
    document.addEventListener('focusin', (event) => {
        if (
            themedSelectActive &&
            !event.target.closest('#themed-select-menu') &&
            !themedSelectActive.trigger.contains(event.target)
        )
            closeThemedSelect();
    });
    window.addEventListener('resize', positionThemedSelect);
    document.addEventListener('scroll', positionThemedSelect, true);
}
let themeTransitionTimer = null;
function syncThemeControls() {
    $('#theme-mode').value = state.prefs.theme;
    syncThemedSelect($('#theme-mode'));
    $('#theme-toggle').setAttribute(
        'aria-label',
        state.prefs.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
    );
}
function setTheme(theme) {
    if (!['dark', 'light'].includes(theme) || theme === state.prefs.theme) return;
    const root = document.documentElement;
    clearTimeout(themeTransitionTimer);
    if (!reduceMotion() && !document.hidden && !new URLSearchParams(location.search).has('smoke')) {
        root.classList.add('theme-changing');
        const brand = $('#theme-toggle');
        for (const animation of brand.getAnimations()) animation.cancel();
        brand.animate(
            [{ transform: 'scale(1)' }, { transform: 'scale(.88)' }, { transform: 'scale(1)' }],
            { duration: 230, easing: 'ease-in-out' },
        );
        themeTransitionTimer = setTimeout(() => root.classList.remove('theme-changing'), 190);
    }
    state.prefs.theme = theme;
    root.dataset.theme = theme;
    monaco.editor.setTheme(themeName());
    syncThemeControls();
    persist();
}
$('#theme-toggle').addEventListener('click', () =>
    setTheme(state.prefs.theme === 'dark' ? 'light' : 'dark'),
);
$('#theme-mode').addEventListener('change', () => setTheme($('#theme-mode').value));
syncThemeControls();
let recordingAction = null;
function selectSettingsSection(section) {
    if (!settingsSections.includes(section)) return;
    if (recordingAction && section !== 'keybinds') cancelKeybindCapture();
    closeThemedSelect();
    closeColorPicker();
    state.prefs.settingsSection = section;
    for (const id of settingsSections) {
        $('#settings-' + id).hidden = id !== section;
        const button = $('[data-settings-section="' + id + '"]');
        button.classList.toggle('active', id === section);
        button.setAttribute('aria-pressed', String(id === section));
    }
    $('#settings-section-title').textContent = $(
        '[data-settings-section="' + section + '"] span',
    ).textContent;
    $('.settings-content').scrollTop = 0;
    persist();
}
function syncAccentControls() {
    const active = activeCustomTheme(),
        picked = active
            ? accentChoices.find((key) => accentPalette[key] === active.colors.accent) || 'custom'
            : state.prefs.accent;
    for (const button of document.querySelectorAll('[data-accent-choice]'))
        button.setAttribute('aria-pressed', String(button.dataset.accentChoice === picked));
    const custom = $('#custom-accent');
    custom.setAttribute('aria-pressed', String(picked === 'custom'));
    custom.style.setProperty(
        '--swatch',
        picked === 'custom'
            ? active?.colors.accent || state.prefs.customAccent
            : 'conic-gradient(#e87575,#d0a35f,#85bd80,#79b7d5,#b497d4,#e87575)',
    );
}
function setAccent(accent, color) {
    if (![...accentChoices, 'custom'].includes(accent)) return;
    const value = accent === 'custom' ? normalizeHex(color) : accentPalette[accent];
    if (!value) return;
    const active = activeCustomTheme();
    if (active) active.colors.accent = value;
    else {
        state.prefs.accent = accent;
        if (accent === 'custom') state.prefs.customAccent = value;
        document.documentElement.dataset.accent = accent;
    }
    monaco.editor.setTheme(themeName());
    syncAccentControls();
    renderThemeLibrary();
    persist();
}
async function setUiScale(value) {
    if (!uiScaleChoices.includes(value)) return false;
    try {
        const result = await window.catfoodDesktop.setUiScale(value);
        if (!result.ok) throw Error('Unable to change UI scale.');
        state.prefs.uiScale = value;
        $('#ui-scale').value = String(value);
        syncThemedSelect($('#ui-scale'));
        persist();
        return true;
    } catch (error) {
        $('#ui-scale').value = String(state.prefs.uiScale);
        addLog(error.message, 'error');
        return false;
    }
}
function applyPrefs() {
    const prefs = state.prefs;
    prefs.fontFamily = fontChoices.includes($('#font-family').value)
        ? $('#font-family').value
        : 'Cascadia Mono';
    prefs.fontSize = Math.max(11, Math.min(24, Number($('#font-size').value) || 14));
    prefs.lineHeight = Math.max(18, Math.min(36, Number($('#line-height').value) || 22));
    prefs.wordWrap = $('#word-wrap').checked;
    prefs.minimap = $('#minimap').checked;
    for (const key of Object.keys(editorDefaults))
        prefs[key] = editorChoices[key] ? $('#' + key).value : $('#' + key).checked;
    normalizeEditorPrefs(prefs);
    document.documentElement.dataset.reducedMotion = String(prefs.reduceAnimations);
    $('#font-size').value = prefs.fontSize;
    $('#line-height').value = prefs.lineHeight;
    editor.updateOptions({
        fontFamily: prefs.fontFamily + ', Consolas, monospace',
        fontSize: prefs.fontSize,
        lineHeight: prefs.lineHeight,
        wordWrap: prefs.wordWrap ? 'on' : 'off',
        minimap: { enabled: prefs.minimap, ...minimapSizing(prefs.minimapWidth) },
        ...extraEditorOptions(),
    });
    for (const model of models.values())
        model.updateOptions({ insertSpaces: prefs.indentStyle === 'spaces' });
    $('#minimap-width').disabled = !prefs.minimap;
    syncMinimapGrip();
    persist();
    if (route === 'editor') updateStatus();
}
function setAutosave(enabled) {
    state.prefs.autosave = Boolean(enabled);
    $('#auto-save').checked = state.prefs.autosave;
    persist();
    updateStatus();
    if (enabled) for (const item of state.scripts.filter((item) => item.dirty)) scheduleDraft(item);
}
function renderKeybinds() {
    $('#keybind-list').innerHTML = shortcutDefinitions
        .map(([id, label]) => {
            const binding = state.prefs.keybinds[id],
                conflicts =
                    binding &&
                    shortcutDefinitions.filter(
                        ([other]) => other !== id && state.prefs.keybinds[other] === binding,
                    );
            const marker = conflicts?.length
                ? `<span class="keybind-conflict" role="img" aria-label="Shortcut conflict" title="Also assigned to ${esc(conflicts.map(([, name]) => name).join(', '))}. First listed action wins.">!</span>`
                : '';
            return `<div class="keybind-row"><span>${esc(label)}</span><div class="keybind-control">${marker}<button class="keybind-value${recordingAction === id ? ' recording' : ''}" data-bind-action="${id}" aria-label="Change ${esc(label)} shortcut">${recordingAction === id ? 'Press shortcut...' : esc(binding || 'Unassigned')}</button></div></div>`;
        })
        .join('');
}
function cancelKeybindCapture() {
    recordingAction = null;
    $('#keybind-note').textContent = '';
    renderKeybinds();
}
function recordKeybind(event) {
    if (event.key === 'Escape') {
        cancelKeybindCapture();
        return;
    }
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return;
    const binding = shortcutFromEvent(event),
        note = $('#keybind-note');
    if (!binding) {
        note.textContent = 'Use Ctrl, Alt, or a function key.';
        return;
    }
    const id = recordingAction;
    state.prefs.keybinds[id] = binding;
    persist();
    cancelKeybindCapture();
    $('[data-bind-action="' + id + '"]')?.focus();
}
let mcpProposal = null,
    mcpRevision = null,
    mcpSyncBusy = false,
    mcpSyncAgain = false;
function sharedDocument() {
    return state.tabs.includes(state.active)
        ? state.scripts.find((s) => s.id === state.active) || null
        : null;
}
function renderMcpSettings() {
    const prefs = state.prefs,
        doc = sharedDocument();
    $('#mcp-enable').checked = prefs.mcpEnabled;
    $('#mcp-diagnostics').checked = prefs.mcpShareDiagnostics;
    $('#mcp-diagnostics').disabled = !prefs.mcpEnabled;
    $('#mcp-source').checked = prefs.mcpShareSource;
    $('#mcp-source').disabled = !prefs.mcpEnabled;
    $('#mcp-proposals').checked = prefs.mcpAllowProposals;
    $('#mcp-proposals').disabled = !prefs.mcpEnabled || !prefs.mcpShareSource;
    $('#mcp-status-button').hidden = !prefs.mcpEnabled;
    $('#mcp-status-button').textContent = mcpProposal ? 'MCP (1 edit)' : 'MCP';
    $('#mcp-review').hidden = !mcpProposal;
    if (mcpProposal) {
        const matching = doc?.id === mcpProposal.documentId && mcpRevision === mcpProposal.revision;
        $('#mcp-proposal-name').textContent = mcpProposal.documentName;
        $('#mcp-proposal-summary').textContent = mcpProposal.summary || 'Proposed document edit';
        $('#mcp-before').textContent =
            state.scripts.find((s) => s.id === mcpProposal.documentId)?.content || '';
        $('#mcp-after').textContent = mcpProposal.text;
        $('#mcp-apply').disabled = !matching;
        $('#mcp-review-note').textContent = matching
            ? ''
            : 'Select the original document, or request a fresh proposal.';
    }
}
async function syncMcpBridge() {
    if (mcpSyncBusy) {
        mcpSyncAgain = true;
        return;
    }
    mcpSyncBusy = true;
    const prefs = state.prefs,
        doc = sharedDocument();
    const data = {
        enabled: prefs.mcpEnabled,
        shareDiagnostics: prefs.mcpShareDiagnostics,
        shareSource: prefs.mcpShareSource,
        allowProposals: prefs.mcpAllowProposals,
    };
    if (data.enabled) {
        data.active = doc
            ? {
                  id: doc.id,
                  name: doc.name,
                  language: isJson(doc) ? 'json' : 'lua',
                  dirty: doc.dirty,
                  ...(data.shareSource ? { source: doc.content } : {}),
              }
            : null;
        if (data.shareDiagnostics)
            data.problems = problems
                .slice(0, 100)
                .map((p) => ({ name: p.name, line: p.line, col: p.col, message: p.message }));
    }
    try {
        const result = await window.catfoodDesktop.mcpSync(data);
        if (result.ok && state.prefs.mcpEnabled) {
            mcpProposal = result.proposal || null;
            mcpRevision = result.active?.revision || null;
        } else {
            mcpProposal = null;
            mcpRevision = null;
        }
    } catch {
        mcpProposal = null;
        mcpRevision = null;
    } finally {
        mcpSyncBusy = false;
        renderMcpSettings();
        if (mcpSyncAgain) {
            mcpSyncAgain = false;
            void syncMcpBridge();
        }
    }
}
function updateMcpPermissions() {
    state.prefs.mcpEnabled = $('#mcp-enable').checked;
    state.prefs.mcpShareDiagnostics = $('#mcp-diagnostics').checked;
    state.prefs.mcpShareSource = $('#mcp-source').checked;
    state.prefs.mcpAllowProposals = state.prefs.mcpShareSource && $('#mcp-proposals').checked;
    if (!state.prefs.mcpEnabled) {
        mcpProposal = null;
        mcpRevision = null;
    }
    persist();
    renderMcpSettings();
    void syncMcpBridge();
}
for (const id of ['mcp-enable', 'mcp-diagnostics', 'mcp-source', 'mcp-proposals'])
    $(`#${id}`).addEventListener('change', updateMcpPermissions);
$('#mcp-copy-config').addEventListener('click', async () => {
    const button = $('#mcp-copy-config');
    try {
        const result = await window.catfoodDesktop.copyMcpConfig();
        if (!result.ok) throw Error('Could not copy MCP configuration');
        button.textContent = 'Copied';
        setTimeout(() => (button.textContent = 'Copy config'), 1000);
    } catch (error) {
        addLog(error.message, 'error');
    }
});
$('#mcp-status-button').addEventListener('click', () => {
    setRoute('settings');
    selectSettingsSection('mcp');
});
$('#mcp-dismiss').addEventListener('click', async () => {
    if (!mcpProposal) return;
    const result = await window.catfoodDesktop.mcpDismiss(mcpProposal.id);
    if (!result.ok) {
        $('#mcp-review-note').textContent = result.error;
        return;
    }
    mcpProposal = null;
    renderMcpSettings();
    void syncMcpBridge();
});
$('#mcp-apply').addEventListener('click', async () => {
    const doc = sharedDocument(),
        proposal = mcpProposal;
    if (!proposal || !doc || doc.id !== proposal.documentId) return;
    const previous = doc.content;
    $('#mcp-apply').disabled = true;
    try {
        const result = await window.catfoodDesktop.mcpAccept({
            id: proposal.id,
            documentId: doc.id,
            source: previous,
        });
        if (!result.ok) throw Error(result.error);
        if (doc.content !== previous)
            throw Error('The document changed before applying the proposal.');
        mcpProposal = null;
        modelFor(doc).setValue(result.proposal.text);
        openScript(doc.id);
        checkScript(doc, false);
        renderMcpSettings();
        void syncMcpBridge();
    } catch (error) {
        $('#mcp-review-note').textContent = error.message;
        $('#mcp-apply').disabled = false;
    }
});
setInterval(() => {
    if (state.prefs.mcpEnabled) void syncMcpBridge();
}, 1000);
function renderSettings() {
    syncThemeControls();
    syncAccentControls();
    $('#ui-scale').value = state.prefs.uiScale;
    $('#font-family').value = state.prefs.fontFamily;
    $('#font-size').value = state.prefs.fontSize;
    $('#line-height').value = state.prefs.lineHeight;
    $('#indentation-size').value = state.prefs.tabSize;
    $('#word-wrap').checked = state.prefs.wordWrap;
    $('#minimap').checked = state.prefs.minimap;
    $('#minimap-width').value = state.prefs.minimapWidth;
    $('#auto-save').checked = state.prefs.autosave;
    $('#closed-tab-recovery').checked = state.prefs.closedTabRecovery;
    for (const key of Object.keys(editorDefaults))
        if (editorChoices[key]) $('#' + key).value = state.prefs[key];
        else $('#' + key).checked = state.prefs[key];
    $('#minimap-width').disabled = !state.prefs.minimap;
    renderThemeLibrary();
    renderPluginList();
    syncThemedSelects();
    renderKeybinds();
    renderMcpSettings();
    selectSettingsSection(state.prefs.settingsSection);
}
let editingThemeId = null,
    activeColorPicker = null;
function positionColorPicker() {
    if (!activeColorPicker) return;
    if (!activeColorPicker.anchor.isConnected) {
        closeColorPicker();
        return;
    }
    const panel = $('#custom-color-picker'),
        rect = activeColorPicker.anchor.getBoundingClientRect();
    panel.style.left =
        Math.max(
            8,
            Math.min(
                innerWidth - panel.offsetWidth - 8,
                activeColorPicker.inline ? rect.left : rect.right - panel.offsetWidth,
            ),
        ) + 'px';
    panel.style.top =
        (rect.bottom + panel.offsetHeight + 8 <= innerHeight
            ? rect.bottom + 6
            : Math.max(8, rect.top - panel.offsetHeight - 6)) + 'px';
}
function updateColorPicker(updateHex = true) {
    const { h, s, v, alpha, explicitAlpha, inline } = activeColorPicker,
        hex = hsvToHex(h, s, v),
        alphaByte = Math.round(alpha * 255)
            .toString(16)
            .padStart(2, '0'),
        value = inline && (explicitAlpha || alpha < 1) ? hex + alphaByte : hex;
    $('#color-square').style.setProperty('--hue', `hsl(${h},100%,50%)`);
    $('#color-square i').style.left = s * 100 + '%';
    $('#color-square i').style.top = (1 - v) * 100 + '%';
    $('#color-hue').value = String(Math.round(h) % 360);
    const opacity = $('#color-alpha');
    opacity.hidden = !inline;
    opacity.value = String(Math.round(alpha * 255));
    opacity.style.setProperty('--picker-rgb', hex);
    $('#picker-swatch').style.background = inline
        ? `linear-gradient(${hex + alphaByte},${hex + alphaByte}),repeating-conic-gradient(#b9b9b9 0% 25%,#efefef 0% 50%) 0/8px 8px`
        : hex;
    if (updateHex) {
        $('#color-hex').value = value;
        $('#color-hex').removeAttribute('aria-invalid');
        $('#color-apply').disabled = false;
    }
}
function closeColorPicker(focus = false) {
    const current = activeColorPicker;
    activeColorPicker = null;
    $('#custom-color-picker').hidden = true;
    if (focus && current?.inline) editor.focus();
    else if (focus && current?.anchor?.isConnected) current.anchor.focus({ preventScroll: true });
}
function openColorPicker(
    anchor,
    hex,
    onApply,
    { inline = false, alpha = 1, explicitAlpha = false } = {},
) {
    if (activeColorPicker?.anchor === anchor) {
        closeColorPicker();
        return;
    }
    closeThemedSelect();
    activeColorPicker = { anchor, onApply, inline, alpha, explicitAlpha, ...hexToHsv(hex) };
    $('#color-hex').maxLength = inline ? 9 : 7;
    $('#custom-color-picker').hidden = false;
    updateColorPicker();
    positionColorPicker();
    animatePopup($('#custom-color-picker'));
    $('#color-hex').focus({ preventScroll: true });
    $('#color-hex').select();
}
function pickColorPoint(event) {
    if (!activeColorPicker) return;
    const r = $('#color-square').getBoundingClientRect(),
        clamp = (n) => Math.max(0, Math.min(1, n));
    activeColorPicker.s = clamp((event.clientX - r.left) / r.width);
    activeColorPicker.v = 1 - clamp((event.clientY - r.top) / r.height);
    updateColorPicker();
}
$('#color-square').addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    $('#color-square').setPointerCapture(event.pointerId);
    pickColorPoint(event);
    event.preventDefault();
});
$('#color-square').addEventListener('pointermove', (event) => {
    if ($('#color-square').hasPointerCapture(event.pointerId)) pickColorPoint(event);
});
$('#color-square').addEventListener('keydown', (event) => {
    if (
        !activeColorPicker ||
        !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
    )
        return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 0.01;
    activeColorPicker.s = Math.max(
        0,
        Math.min(
            1,
            activeColorPicker.s +
                (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
        ),
    );
    activeColorPicker.v = Math.max(
        0,
        Math.min(
            1,
            activeColorPicker.v +
                (event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0),
        ),
    );
    updateColorPicker();
});
$('#color-hue').addEventListener('input', () => {
    if (activeColorPicker) {
        activeColorPicker.h = Number($('#color-hue').value);
        updateColorPicker();
    }
});
$('#color-alpha').addEventListener('input', () => {
    if (activeColorPicker?.inline) {
        activeColorPicker.alpha = Number($('#color-alpha').value) / 255;
        activeColorPicker.explicitAlpha = true;
        updateColorPicker();
    }
});
$('#color-hex').addEventListener('input', () => {
    const parsed = parsePickerHex($('#color-hex').value, activeColorPicker?.inline);
    $('#color-hex').setAttribute('aria-invalid', String(!parsed));
    $('#color-apply').disabled = !parsed;
    if (parsed && activeColorPicker) {
        Object.assign(activeColorPicker, hexToHsv(parsed.hex), {
            alpha: parsed.alpha,
            explicitAlpha: parsed.explicitAlpha,
        });
        updateColorPicker(false);
    }
});
$('#color-hex').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !$('#color-apply').disabled) {
        event.preventDefault();
        $('#color-apply').click();
    }
});
$('#color-apply').addEventListener('click', () => {
    const parsed = parsePickerHex($('#color-hex').value, activeColorPicker?.inline);
    if (!parsed || !activeColorPicker) return;
    const apply = activeColorPicker.onApply;
    closeColorPicker(true);
    apply(parsed.hex, parsed.alpha);
});
document.addEventListener(
    'pointerdown',
    (event) => {
        if (
            activeColorPicker &&
            !$('#custom-color-picker').contains(event.target) &&
            !activeColorPicker.anchor.contains(event.target)
        )
            closeColorPicker();
    },
    true,
);
window.addEventListener('resize', positionColorPicker);
$('.settings-content').addEventListener('scroll', () => {
    if (activeColorPicker) positionColorPicker();
});
$('#custom-accent').addEventListener('click', (event) => {
    const active = activeCustomTheme();
    openColorPicker(
        event.currentTarget,
        active?.colors.accent || accentPalette[state.prefs.accent] || state.prefs.customAccent,
        (hex) => setAccent('custom', hex),
    );
});
$('#code-editor').addEventListener(
    'mousedown',
    (event) => {
        const swatch = event.target.closest('.colorpicker-color-decoration'),
            model = editor.getModel();
        if (event.button !== 0 || !swatch || !model || route !== 'editor') return;
        event.preventDefault();
        event.stopPropagation();
        const target = editor.getTargetAtClientPoint(event.clientX, event.clientY),
            position = target?.range
                ? { lineNumber: target.range.startLineNumber, column: target.range.startColumn }
                : target?.position;
        if (!position) return;
        const colors = colorLiterals.provideDocumentColors(model),
            sameLine = colors.filter((info) => info.range.startLineNumber === position.lineNumber);
        const info =
            sameLine.find((info) => info.range.startColumn === position.column + 1) ||
            sameLine.find((info) => info.range.startColumn === position.column) ||
            sameLine.find((info) => info.range.containsPosition(position));
        if (!info) return;
        editor.getContribution('editor.contrib.hover')?.hideContentHover();
        const original = model.getValueInRange(info.range),
            color = info.color,
            hex =
                '#' +
                [color.red, color.green, color.blue]
                    .map((value) =>
                        Math.round(value * 255)
                            .toString(16)
                            .padStart(2, '0'),
                    )
                    .join(''),
            digits = original.slice(original[0] === '#' ? 1 : 2),
            version = model.getVersionId();
        openColorPicker(
            swatch,
            hex,
            (picked, alpha) => {
                if (
                    editor.getModel() !== model ||
                    model.getVersionId() !== version ||
                    model.getValueInRange(info.range) !== original
                )
                    return;
                const next = formatColorLiteral(original, { ...parseColorLiteral(picked), alpha });
                if (!next || next === original) return;
                editor.pushUndoStop();
                editor.executeEdits('catfood-color-picker', [
                    { range: info.range, text: next, forceMoveMarkers: true },
                ]);
                editor.pushUndoStop();
                editor.focus();
            },
            {
                inline: true,
                alpha: color.alpha,
                explicitAlpha: digits.length === 8 || (original[0] === '#' && digits.length === 4),
            },
        );
    },
    true,
);
editor.onDidChangeModel(() => {
    if (activeColorPicker?.inline) closeColorPicker();
});
editor.onDidChangeModelContent(() => {
    if (activeColorPicker?.inline) closeColorPicker();
});
editor.onDidScrollChange((event) => {
    if (activeColorPicker?.inline && (event.scrollTopChanged || event.scrollLeftChanged))
        closeColorPicker();
});

function renderThemeLibrary() {
    const active = activeCustomTheme(),
        list = state.prefs.customThemes;
    $('#theme-list').innerHTML =
        `<div class="library-row"><div class="library-icon">${icon('appearance')}</div><div class="library-name"><strong>Built-in theme</strong><small>Dark or light</small></div>${active ? '<button class="button secondary" data-theme-use="">Use</button>' : '<span class="library-active">Active</span>'}</div>` +
        list
            .map(
                (theme) =>
                    `<div class="library-row"><div class="theme-preview" style="--preview-bg:${theme.colors.background};--preview-fg:${theme.colors.foreground};--preview-accent:${theme.colors.accent}"><span></span><i></i></div><div class="library-name"><strong>${esc(theme.name)}</strong><small>Custom theme</small></div>${theme.id === active?.id ? '<span class="library-active">Active</span>' : `<button class="button secondary" data-theme-use="${theme.id}">Use</button>`}<button class="icon-button" data-theme-edit="${theme.id}" aria-label="Edit ${esc(theme.name)}">${icon('rename')}</button><button class="icon-button" data-theme-remove="${theme.id}" aria-label="Remove ${esc(theme.name)}">${icon('trash')}</button></div>`,
            )
            .join('');
    const edited = list.find((theme) => theme.id === editingThemeId);
    $('#theme-editor').hidden = !edited;
    if (edited) {
        $('#theme-name').value = edited.name;
        for (const button of document.querySelectorAll('[data-theme-color]')) {
            const value = edited.colors[button.dataset.themeColor];
            button.querySelector('i').style.background = value;
            button.querySelector('small').textContent = value;
        }
    }
}
function applyThemeSelection(id) {
    state.prefs.activeThemeId = id || null;
    monaco.editor.setTheme(themeName());
    syncAccentControls();
    renderThemeLibrary();
    persist();
}
function addTheme(entry) {
    if (state.prefs.customThemes.length >= 20) throw Error('Maximum of 20 custom themes.');
    const theme = { id: crypto.randomUUID(), ...entry };
    state.prefs.customThemes.push(theme);
    editingThemeId = theme.id;
    renderThemeLibrary();
    persist();
    return theme;
}
function exportJson(name, value) {
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = name.replace(/[^\w.-]+/g, '-') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function readLocalJson(input, max) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return null;
    if (file.size > max) throw Error('File is too large.');
    return JSON.parse(await file.text());
}
$('#theme-create').addEventListener('click', () => {
    try {
        addTheme({
            name: 'Custom theme ' + (state.prefs.customThemes.length + 1),
            colors: { ...themeDefaults },
        });
        $('#theme-name').focus();
        $('#theme-name').select();
    } catch (error) {
        $('#theme-note').textContent = error.message;
    }
});
$('#theme-import').addEventListener('click', () => $('#theme-file').click());
$('#theme-file').addEventListener('change', async () => {
    try {
        const value = await readLocalJson($('#theme-file'), 65536);
        if (value) {
            addTheme(normalizeThemeEntry(value));
            $('#theme-note').textContent = 'Theme imported.';
        }
    } catch (error) {
        $('#theme-note').textContent = error.message;
    }
});
$('#theme-list').addEventListener('click', (event) => {
    const b = event.target.closest('[data-theme-use],[data-theme-edit],[data-theme-remove]');
    if (!b) return;
    if (b.hasAttribute('data-theme-use')) applyThemeSelection(b.dataset.themeUse);
    else if (b.hasAttribute('data-theme-edit')) {
        editingThemeId = b.dataset.themeEdit;
        renderThemeLibrary();
        $('#theme-editor').scrollIntoView({ block: 'nearest' });
    } else {
        const id = b.dataset.themeRemove;
        state.prefs.customThemes = state.prefs.customThemes.filter((theme) => theme.id !== id);
        if (editingThemeId === id) editingThemeId = null;
        if (state.prefs.activeThemeId === id) applyThemeSelection(null);
        else {
            renderThemeLibrary();
            persist();
        }
    }
});
$('#theme-editor-close').addEventListener('click', () => {
    editingThemeId = null;
    renderThemeLibrary();
});
$('#theme-name').addEventListener('change', () => {
    const theme = state.prefs.customThemes.find((t) => t.id === editingThemeId);
    if (theme) {
        theme.name = $('#theme-name').value.trim() || theme.name;
        renderThemeLibrary();
        persist();
    }
});
for (const button of document.querySelectorAll('[data-theme-color]'))
    button.addEventListener('click', () => {
        const theme = state.prefs.customThemes.find((t) => t.id === editingThemeId),
            key = button.dataset.themeColor;
        if (theme)
            openColorPicker(button, theme.colors[key], (hex) => {
                theme.colors[key] = hex;
                monaco.editor.setTheme(themeName());
                syncAccentControls();
                renderThemeLibrary();
                persist();
            });
    });
$('#reset-custom-theme').addEventListener('click', () => {
    const theme = state.prefs.customThemes.find((t) => t.id === editingThemeId);
    if (theme) {
        theme.colors = { ...themeDefaults };
        monaco.editor.setTheme(themeName());
        syncAccentControls();
        renderThemeLibrary();
        persist();
    }
});
$('#theme-export').addEventListener('click', () => {
    const theme = state.prefs.customThemes.find((t) => t.id === editingThemeId);
    if (theme) exportJson(theme.name, { name: theme.name, colors: theme.colors });
});
function renderPluginList() {
    $('#plugin-list').innerHTML = state.prefs.editorPlugins.length
        ? state.prefs.editorPlugins
              .map(
                  (plugin, index) =>
                      `<div class="library-row"><div class="library-icon">${icon('plugins')}</div><div class="library-name"><strong>${esc(plugin.name)}</strong><small>${plugin.snippets.length} snippet${plugin.snippets.length === 1 ? '' : 's'}</small></div><label class="switch"><input data-plugin-enable="${index}" type="checkbox" ${plugin.enabled ? 'checked' : ''} aria-label="Enable ${esc(plugin.name)}"><span></span></label><button class="icon-button" data-remove-plugin="${index}" aria-label="Remove ${esc(plugin.name)}">${icon('trash')}</button></div>`,
              )
              .join('')
        : '<div class="library-empty">No plugins installed.</div>';
}
$('#plugin-import').addEventListener('click', () => $('#plugin-file').click());
$('#plugin-file').addEventListener('change', async () => {
    try {
        const value = await readLocalJson($('#plugin-file'), 180000);
        if (!value) return;
        const plugin = normalizePlugin(value),
            list = state.prefs.editorPlugins,
            index = list.findIndex((p) => p.name === plugin.name);
        if (index >= 0) list[index] = plugin;
        else {
            if (list.length >= 12) throw Error('Maximum of 12 plugins.');
            list.push(plugin);
        }
        $('#plugin-note').textContent = 'Plugin installed.';
        persist();
        renderPluginList();
    } catch (error) {
        $('#plugin-note').textContent = error.message;
    }
});
$('#plugin-template').addEventListener('click', () =>
    exportJson('notes-plugin', {
        name: 'Notes',
        snippets: [{ label: 'note', body: '-- Note: ', description: 'Insert a note comment' }],
    }),
);
$('#plugin-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-plugin]');
    if (button) {
        state.prefs.editorPlugins.splice(Number(button.dataset.removePlugin), 1);
        persist();
        renderPluginList();
    }
});
$('#plugin-list').addEventListener('change', (event) => {
    const input = event.target.closest('[data-plugin-enable]');
    if (input) {
        state.prefs.editorPlugins[Number(input.dataset.pluginEnable)].enabled = input.checked;
        persist();
    }
});
$('.settings-nav').addEventListener('click', (event) => {
    const hit = event.target.closest('[data-settings-section]');
    if (hit) selectSettingsSection(hit.dataset.settingsSection);
});
$('#script-memory-guard').value = String(state.prefs.scriptMemoryMb);
syncThemedSelect($('#script-memory-guard'));
$('#script-memory-guard').addEventListener('change', () => {
    state.prefs.scriptMemoryMb = memoryGuard(Number($('#script-memory-guard').value));
    $('#script-memory-guard').value = String(state.prefs.scriptMemoryMb);
    syncThemedSelect($('#script-memory-guard'));
    persist();
});
$('#settings-view').addEventListener('click', (event) => {
    if (event.target === $('#settings-view')) setRoute(lastWorkspaceRoute);
});
$('#accent-options').addEventListener('click', (event) => {
    const hit = event.target.closest('[data-accent-choice]');
    if (hit) setAccent(hit.dataset.accentChoice);
});
$('#ui-scale').addEventListener('change', () => void setUiScale(Number($('#ui-scale').value)));
$('#indentation-size').addEventListener('change', () =>
    setSpacing(Number($('#indentation-size').value)),
);
$('#minimap-width').addEventListener('change', () =>
    setMinimapWidth(Number($('#minimap-width').value), true),
);
$('#auto-save').addEventListener('change', () => setAutosave($('#auto-save').checked));
$('#closed-tab-recovery').addEventListener('change', () => {
    state.prefs.closedTabRecovery = $('#closed-tab-recovery').checked;
    persist();
});
$('#open-workspace').addEventListener('click', async () => {
    try {
        const result = await window.catfoodDesktop.openWorkspace();
        if (!result.ok) throw Error(result.error || 'Could not open folder.');
    } catch (error) {
        addLog(error.message, 'error');
    }
});
$('#keybind-list').addEventListener('click', (event) => {
    const hit = event.target.closest('[data-bind-action]');
    if (!hit) return;
    recordingAction = hit.dataset.bindAction;
    $('#keybind-note').textContent = 'Press a key combination, or Escape to cancel.';
    renderKeybinds();
    $('[data-bind-action="' + recordingAction + '"]')?.focus();
});
$('#reset-keybinds').addEventListener('click', () => {
    state.prefs.keybinds = { ...defaultKeybinds };
    persist();
    cancelKeybindCapture();
});
void window.catfoodDesktop.workspaceInfo().then((info) => {
    if (info?.path) $('#workspace-location').textContent = info.path;
});
initializeThemedSelects();
if (state.prefs.uiScale !== 100) void setUiScale(state.prefs.uiScale);
renderSettings();

/* Drag-and-drop reorders items or moves workspace files and folders. */
let orderDrag = null,
    orderTarget = null;
function orderEntry(target) {
    const node = target.closest(
        '#tabs [data-order-tab],#file-list [data-file],#file-list [data-folder],#autorun-list [data-autorun],#panel-tabs [data-panel]',
    );
    if (!node || !node.draggable) return null;
    if (node.dataset.panel) return { kind: 'panel', id: node.dataset.panel, node };
    if (node.dataset.orderTab) return { kind: 'tab', id: node.dataset.orderTab, node };
    if (node.dataset.autorun) return { kind: 'autorun', id: node.dataset.autorun, node };
    if (node.dataset.folder) {
        const item = state.folders.find((f) => f.id === node.dataset.folder);
        return item
            ? {
                  kind: 'tree',
                  entryType: 'folder',
                  id: item.id,
                  parent: item.parentId ?? null,
                  node,
              }
            : null;
    }
    const item = state.scripts.find((f) => f.id === node.dataset.file && !f.temporary);
    return item
        ? { kind: 'tree', entryType: 'file', id: item.id, parent: item.folderId ?? null, node }
        : null;
}
function clearOrderTarget() {
    if (orderTarget) orderTarget.node.classList.remove('drop-before', 'drop-after', 'drop-inside');
    orderTarget = null;
}
function finishOrderDrag() {
    clearOrderTarget();
    if (orderDrag) orderDrag.node.classList.remove('order-dragging');
    orderDrag = null;
}
function validOrderTarget(target) {
    return (
        orderDrag &&
        target &&
        orderDrag.id !== target.id &&
        orderDrag.kind === target.kind &&
        orderDrag.parent === target.parent &&
        (target.kind !== 'tab' || isPinned(orderDrag.id) === isPinned(target.id))
    );
}
function dropAfter(target, event) {
    const bounds = target.node.getBoundingClientRect();
    return target.kind === 'tab' || target.kind === 'panel'
        ? event.clientX > (bounds.left + bounds.right) / 2
        : event.clientY > (bounds.top + bounds.bottom) / 2;
}
function orderDropIntent(event) {
    if (!orderDrag) return null;
    const target = orderEntry(event.target);
    if (orderDrag.kind === 'tree') {
        const movable = (parent) =>
            orderDrag.entryType === 'file'
                ? orderDrag.parent !== parent
                : canMoveFolder(orderDrag.id, parent);
        const header = event.target.closest('.tree-heading'),
            root =
                event.target.closest('#root-toggle') ||
                (header?.contains($('#root-toggle')) ? $('#root-toggle') : null);
        if (root && movable(null))
            return { mode: 'move', node: root, parent: null, marker: 'drop-inside' };
        if (target?.kind === 'tree' && target.id !== orderDrag.id) {
            if (target.entryType === 'folder') {
                const bounds = target.node.getBoundingClientRect(),
                    fraction = (event.clientY - bounds.top) / Math.max(1, bounds.height);
                if (fraction >= 0.2 && fraction <= 0.8)
                    return movable(target.id)
                        ? {
                              mode: 'move',
                              node: target.node,
                              parent: target.id,
                              marker: 'drop-inside',
                          }
                        : null;
            }
            if (orderDrag.parent !== target.parent) {
                if (!movable(target.parent)) return null;
                const after = dropAfter(target, event);
                return {
                    mode: 'move',
                    node: target.node,
                    parent: target.parent,
                    anchor: target.id,
                    after,
                    marker: after ? 'drop-after' : 'drop-before',
                };
            }
        }
    }
    if (!validOrderTarget(target)) return null;
    const after = dropAfter(target, event);
    return { ...target, mode: 'order', after, marker: after ? 'drop-after' : 'drop-before' };
}
function applyOrder(source, target, after) {
    const previous = {
            tabs: state.tabs,
            autoruns: state.autoruns,
            explorerOrder: state.explorerOrder,
        },
        previousPanelOrder = state.prefs.panelOrder;
    if (source.kind === 'panel') {
        state.prefs.panelOrder = reordered(state.prefs.panelOrder, source.id, target.id, after);
    } else if (source.kind === 'tab') {
        state.tabs = reordered(state.tabs, source.id, target.id, after);
    } else if (source.kind === 'autorun') {
        const ids = reordered(
            state.autoruns.map((a) => a.scriptId),
            source.id,
            target.id,
            after,
        );
        const entries = new Map(state.autoruns.map((a) => [a.scriptId, a]));
        state.autoruns = ids.map((id) => entries.get(id));
    } else {
        const ids = treeChildren(source.parent).map(({ item }) => item.id);
        state.explorerOrder = {
            ...state.explorerOrder,
            [treeOrderKey(source.parent)]: reordered(ids, source.id, target.id, after),
        };
    }
    if (!persist()) {
        Object.assign(state, previous);
        state.prefs.panelOrder = previousPanelOrder;
        addLog('Could not save item order.', 'error');
    }
    if (source.kind === 'panel') renderPanelTabs();
    else if (source.kind === 'tab') renderTabs();
    else renderFiles();
}
let externalDropTarget = null;
function clearExternalDrop() {
    externalDropTarget?.classList.remove('drop-inside');
    externalDropTarget = null;
}
window.addEventListener(
    'dragover',
    (event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
        const target = event.target.closest('#file-list [data-folder]');
        if (target !== externalDropTarget) {
            clearExternalDrop();
            externalDropTarget = target;
            target?.classList.add('drop-inside');
        }
    },
    true,
);
window.addEventListener(
    'drop',
    (event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        event.stopPropagation();
        const files = Array.from(event.dataTransfer.files),
            folderId = externalDropTarget?.dataset.folder ?? selectedFolder;
        clearExternalDrop();
        if (files.length)
            void window.catfoodDesktop
                .importDropped(files, importFolderParts(folderId))
                .then(consumeImports)
                .catch((error) => addLog('Could not import files: ' + error.message, 'error'));
    },
    true,
);
window.addEventListener(
    'dragleave',
    (event) => {
        if (!event.relatedTarget) clearExternalDrop();
    },
    true,
);
$('#app').addEventListener('dragstart', (event) => {
    const source = orderEntry(event.target);
    if (
        !source ||
        movingFiles.has(source.id) ||
        event.target.closest('.tab-close') ||
        !event.dataTransfer
    )
        return;
    finishOrderDrag();
    orderDrag = source;
    source.node.classList.add('order-dragging');
    event.dataTransfer.setData('application/x-catfood-order', source.id);
    event.dataTransfer.effectAllowed = 'move';
});
$('#app').addEventListener('dragover', (event) => {
    if (!orderDrag) return;
    const intent = orderDropIntent(event);
    if (!intent) {
        clearOrderTarget();
        return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (orderTarget?.node === intent.node && orderTarget.marker === intent.marker) return;
    clearOrderTarget();
    orderTarget = intent;
    intent.node.classList.add(intent.marker);
});
$('#app').addEventListener('dragleave', (event) => {
    if (orderTarget && !orderTarget.node.contains(event.relatedTarget)) clearOrderTarget();
});
$('#app').addEventListener('drop', (event) => {
    if (!orderDrag) return;
    event.preventDefault();
    const source = orderDrag,
        intent = orderDropIntent(event);
    finishOrderDrag();
    if (intent?.mode === 'move')
        void (source.entryType === 'folder' ? moveWorkspaceFolder : moveWorkspaceFile)(
            source.id,
            intent.parent,
            intent.anchor,
            intent.after,
        );
    else if (intent?.mode === 'order') applyOrder(source, intent, intent.after);
});
$('#app').addEventListener('dragend', finishOrderDrag);
$('#app').addEventListener('contextmenu', contextMenu);
$('#app').addEventListener('click', (event) => {
    const hit = event.target.closest(
        '[data-route], [data-file], [data-autorun], [data-folder], [data-close], [data-panel], [data-problem], [data-profile-document], [data-profile-line], [data-context]',
    );
    if (hit?.dataset.context && menuTarget) {
        const target = menuTarget,
            action = hit.dataset.context,
            anchor = menuAnchor;
        closeMenu();
        if (action === 'open') openScript(target.id);
        else if (action === 'rename') openInlineRename(target.type, target.id, anchor);
        else if (action === 'save') void saveAsScript(target.id);
        else if (action === 'reveal') void revealScript(target.id);
        else if (action === 'config') openConfig(target.id);
        else if (action === 'autorun') openAutorun(target.id);
        else if (action === 'removeAutorun') removeAutorun(target.id);
        else if (action === 'newFile') newScript(target.id);
        else if (action === 'newJson') newScript(target.id, 'json');
        else if (action === 'newFolder') openNameTask('newFolder', null, target.id);
        else if (action === 'close') closeTab(target.id);
        else if (action === 'duplicate') void duplicateWorkspaceFile(target.id);
        else if (action === 'deleteFile') void deleteWorkspaceFile(target.id);
        else if (action === 'reloadFile') void reloadWorkspaceFile(target.id);
        else if (action === 'history') void openHistory(target.id);
        else if (action === 'pinTab') toggleTabPin(target.id);
        else if (action === 'closeOthers') closeOtherTabs(target.id);
        else if (action === 'closeAll') closeUnpinnedTabs();
        return;
    }
    if (!$('#tree-menu').hidden) closeMenu();
    if (!hit) return;
    if (hit.dataset.route) setRoute(hit.dataset.route);
    if (hit.dataset.folder) {
        const folder = state.folders.find((f) => f.id === hit.dataset.folder);
        if (folder) {
            selectedFolder = folder.id;
            folder.expanded = !folder.expanded;
            persist();
            renderFiles();
            restoreWorkspaceFocus('#file-list', 'folder', folder.id);
        }
    }
    if (hit.dataset.autorun) openScript(hit.dataset.autorun);
    if (hit.dataset.file) {
        if (hit.closest('#search-results')) {
            openSearchResult(hit);
            return;
        }
        const id = hit.dataset.file,
            origin = hit.closest('#file-list')
                ? '#file-list'
                : hit.closest('#tabs')
                  ? '#tabs'
                  : null;
        openScript(id);
        if (!$('#search-modal').hidden) closeSearch();
        if (origin) restoreWorkspaceFocus(origin, 'file', id);
    }
    if (hit.dataset.close) closeTab(hit.dataset.close);
    if (hit.dataset.panel) selectPanel(hit.dataset.panel);
    if (hit.dataset.profileDocument) {
        openScript(hit.dataset.profileDocument);
        renderScriptProfiling(true);
    }
    if (hit.dataset.profileLine) {
        const row = scriptProfiles.get(state.active);
        if (row && editor.getModel()?.getVersionId() === row.version) {
            const line = Math.max(
                1,
                Math.min(editor.getModel().getLineCount(), Number(hit.dataset.profileLine)),
            );
            editor.revealLineInCenter(line);
            editor.setPosition({ lineNumber: line, column: 1 });
            editor.focus();
        }
    }
    if (hit.dataset.problem !== undefined) {
        const p = problems[Number(hit.dataset.problem)];
        if (p) {
            openScript(p.id);
            editor.revealLineInCenter(p.line);
            editor.setPosition({ lineNumber: p.line, column: p.col });
            editor.focus();
        }
    }
});
$('#tabs').addEventListener('mousedown', (event) => {
    if (event.button === 1 && event.target.closest('[data-order-tab]')) event.preventDefault();
});
$('#tabs').addEventListener('auxclick', (event) => {
    const tab = event.target.closest('[data-order-tab]');
    if (event.button !== 1 || !tab) return;
    event.preventDefault();
    event.stopPropagation();
    closeTab(tab.dataset.orderTab);
});
for (const id of ['add-script', 'new-tab', 'home-new']) {
    const button = $(`#${id}`);
    button.addEventListener('click', () => {
        closeMenu();
        newScript();
    });
    button.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
        newScript(selectedFolder, 'json');
    });
}
$('#home-open').addEventListener('click', () => void openExistingFiles());
$('#add-autorun').addEventListener('click', () => openAutorun());
$('#autorun-toggle').addEventListener('click', () => toggleSection('autoruns'));
$('#autorun-script').addEventListener('change', loadAutorunConditions);
$('#autorun-save').addEventListener('click', saveAutorun);
$('#autorun-close').addEventListener('click', closeAutorun);
$('#add-folder').addEventListener('click', () => openNameTask('newFolder', null, selectedFolder));
$('#root-toggle').addEventListener('click', () => toggleSection('scripts'));
$('#sidebar-toggle').addEventListener('click', () => toggleExplorer());
$('#footer-problems').addEventListener('click', () => {
    stopPanelAnimation();
    if (collapsed) {
        panel = 'problems';
        collapsed = false;
        renderPanel();
    } else if (panel === 'problems') renderPanel();
    else selectPanel('problems');
});

$('#rename-cancel').addEventListener('click', closeRename);
$('#rename-confirm').addEventListener('click', renameScript);
$('#rename-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') renameScript();
});
$('#rename-modal').addEventListener('click', (e) => {
    if (e.target === $('#rename-modal')) closeRename();
});
function updateWindowControls(state) {
    if (!state) return;
    const button = $('#window-maximize');
    button.innerHTML = icon(state.maximized ? 'windowRestore' : 'windowMax');
    button.setAttribute('aria-label', state.maximized ? 'Restore' : 'Maximize');
}
$('#open-docs').addEventListener('click', async () => {
    try {
        const result = await window.catfoodDesktop.openDocs();
        if (!result.ok) throw Error(result.error || 'Could not open documentation.');
    } catch (error) {
        addLog('Could not open documentation: ' + error.message, 'error');
    }
});
$('#window-minimize').addEventListener(
    'click',
    () => void window.catfoodDesktop.windowAction('minimize'),
);
$('#window-maximize').addEventListener(
    'click',
    () => void window.catfoodDesktop.windowAction('toggle-maximize'),
);
$('#window-close').addEventListener(
    'click',
    () => void window.catfoodDesktop.windowAction('close'),
);
$('#attachment-status').addEventListener('click', () => void attachRuntime());
$('#reload-runtime').addEventListener('click', () => void reloadRuntime());
$('#execute-script').addEventListener('click', () => void executeRuntime());
$('#stop-script').addEventListener('click', () => void stopRuntime());
$('#stop-all-scripts').addEventListener('click', () => void stopRuntime(true));
window.catfoodDesktop.onScriptUpdates(scriptUpdates);
void window.catfoodDesktop
    .runtimeStatus()
    .then((status) => {
        if (status?.attached) {
            runtimeAttached = true;
            runtimeApiVersion = status.runtime?.apiVersion || 1;
            $('#attachment-status').textContent = 'Attached · ' + status.pid;
            $('#attachment-status').title = status.runtime?.updateNeeded
                ? 'Runtime update available: reload API 8+ runtimes, or restart Minecraft once for older versions.'
                : 'Connected to Minecraft';
            if (status.runtime?.updateNeeded)
                addLog(
                    'Minecraft has an older Catfood runtime loaded. API 8+ can use Reload runtime; older versions need one Minecraft restart.',
                    'info',
                );
            updateStatus();
        }
    })
    .catch(() => {});
window.catfoodDesktop.onWindowState(updateWindowControls);
void window.catfoodDesktop.windowState().then(updateWindowControls);
$('#settings-open').addEventListener('click', () =>
    setRoute(route === 'settings' ? lastWorkspaceRoute : 'settings'),
);
$('#settings-back').addEventListener('click', () => setRoute(lastWorkspaceRoute));
$('#search-input').addEventListener('input', renderSearch);
$('#search-results').addEventListener('click', (e) => {
    const hit = e.target.closest('.search-result');
    if (hit) {
        e.stopPropagation();
        openSearchResult(hit);
    }
});
$('#search-modal').addEventListener('keydown', (e) => {
    const rows = [...$('#search-results').querySelectorAll('.search-result')],
        index = rows.indexOf(document.activeElement);
    if (e.key === 'Enter' && document.activeElement === $('#search-input')) {
        e.preventDefault();
        openSearchResult(rows[0]);
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = index + (e.key === 'ArrowDown' ? 1 : -1);
        if (index < 0) {
            (e.key === 'ArrowDown' ? rows[0] : rows.at(-1))?.focus();
        } else if (next < 0) $('#search-input').focus();
        else rows[Math.min(rows.length - 1, next)]?.focus();
    }
});
$('#search-modal').addEventListener('click', (e) => {
    if (e.target === $('#search-modal')) closeSearch();
});
let panelAnimation = null;
function stopPanelAnimation(keepLayout = false) {
    panelAnimation?.();
    panelAnimation = null;
    $('#output-panel').classList.remove('animating');
    if (!keepLayout) endLayoutMotion('dock');
}
$('#collapse-panel').addEventListener('click', () => {
    const dock = $('#output-panel');
    const arrow = $('#collapse-panel .ui-icon');
    const from = dock.getBoundingClientRect().height;
    const fromAngle = panelAngle;
    cancelPanelSwitch();
    stopPanelAnimation(true);
    collapsed = !collapsed;
    const target = collapsed ? DOCK_COLLAPSED_HEIGHT : dockHeight();
    const targetAngle = collapsed ? 180 : 0;
    if (reduceMotion()) {
        panelAngle = targetAngle;
        renderPanel();
        endLayoutMotion('dock');
        layoutEditor();
        return;
    }
    beginLayoutMotion('dock');
    dock.classList.add('animating');
    renderPanel();
    panelAnimation = animateUI(
        LAYOUT_ANIMATION_MS,
        (eased) => {
            dock.style.flexBasis = `${interpolate(from, target, eased)}px`;
            panelAngle = interpolate(fromAngle, targetAngle, eased);
            arrow.style.transform = `rotate(${panelAngle}deg)`;
        },
        () => {
            panelAnimation = null;
            stopPanelAnimation(true);
            renderPanel();
            endLayoutMotion('dock');
        },
    );
});
const dockGrip = $('#panel-resize');
dockGrip.tabIndex = 0;
let dockDrag = null;
function canResizeDock() {
    return !collapsed && !$('#output-panel').classList.contains('animating');
}
function finishDockDrag() {
    if (!dockDrag) return;
    dockDrag = null;
    dockGrip.classList.remove('dragging');
    persist();
}
dockGrip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !canResizeDock()) return;
    dockDrag = { startY: event.clientY, startHeight: dockHeight() };
    dockGrip.setPointerCapture(event.pointerId);
    dockGrip.classList.add('dragging');
    event.preventDefault();
});
dockGrip.addEventListener('pointermove', (event) => {
    if (dockDrag) resizeDock(dockDrag.startHeight + dockDrag.startY - event.clientY);
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    dockGrip.addEventListener(event, finishDockDrag);
}
dockGrip.addEventListener('keydown', (event) => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key) || !canResizeDock()) return;
    event.preventDefault();
    const delta = event.key === 'ArrowUp' ? RESIZE_KEY_STEP : -RESIZE_KEY_STEP;
    resizeDock(dockHeight() + delta);
    renderPanel();
    persist();
});
window.addEventListener('resize', applyDockHeight);

for (const id of [
    'font-family',
    'font-size',
    'line-height',
    'word-wrap',
    'minimap',
    ...Object.keys(editorDefaults),
])
    $(`#${id}`).addEventListener('change', applyPrefs);
editor.onDidChangeCursorPosition(updateCursorStatus);
function runShortcut(action) {
    if (['newLua', 'newJson', 'nextTab', 'previousTab', 'closeTab', 'reopenTab'].includes(action))
        closeMenu();
    if (action === 'newLua') newScript(selectedFolder, 'lua');
    else if (action === 'newJson') newScript(selectedFolder, 'json');
    else if (action === 'nextTab') cycleTabs(1);
    else if (action === 'previousTab') cycleTabs(-1);
    else if (action === 'closeTab' && route === 'editor') {
        closeTab(state.active);
        if (route === 'editor') editor.focus();
    } else if (action === 'reopenTab') reopenClosedTab();
    else if (action === 'save' && route === 'editor' && !nameTask) void saveAndCheck();
    else if (action === 'rename' && !nameTask && $('#search-modal').hidden) openRename();
    else if (action === 'quickOpen' && !nameTask) openSearch();
    else if (action === 'openFiles' && !nameTask) void openExistingFiles();
    else if (action === 'workspaceSearch' && !nameTask) openSearch('content');
    else if (action === 'goToDefinition' && route === 'editor' && !nameTask) {
        const model = editor.getModel(),
            position = editor.getPosition();
        const definition =
            model?.getLanguageId() === 'lua' && position
                ? luaIntelligence.definitions.provideDefinition(model, position)
                : null;
        if (definition && definition.uri.toString() === model.uri.toString()) {
            const target = {
                lineNumber: definition.range.startLineNumber,
                column: definition.range.startColumn,
            };
            editor.setPosition(target);
            editor.revealPositionInCenterIfOutsideViewport(target);
            editor.focus();
        } else void editor.getAction('editor.action.revealDefinition')?.run();
    } else if (action === 'suggest' && route === 'editor' && !nameTask)
        void editor.getAction('editor.action.triggerSuggest')?.run();
    else if (action === 'goToLine' && route === 'editor' && !nameTask && $('#search-modal').hidden)
        openGotoLine();
    else if (action === 'toggleSidebar') toggleExplorer();
    else if (action === 'commandPalette' && !nameTask) openSearch('commands');
    else if (
        action === 'outline' &&
        route === 'editor' &&
        !nameTask &&
        editor.getModel()?.getLanguageId() === 'lua'
    )
        openSearch('outline');
    else if (action === 'format' && !nameTask && $('#search-modal').hidden) formatDocument();
    else if (
        action === 'renameSymbol' &&
        route === 'editor' &&
        !nameTask &&
        $('#search-modal').hidden
    )
        openRenameSymbol();
    else if (action === 'history' && route === 'editor' && !nameTask) void openHistory();
    else if (
        action === 'references' &&
        route === 'editor' &&
        !nameTask &&
        $('#search-modal').hidden
    )
        openReferences();
    else if (
        ['selectNext', 'selectAllOccurrences'].includes(action) &&
        route === 'editor' &&
        !nameTask &&
        $('#search-modal').hidden
    ) {
        editor.focus();
        void editor
            .getAction(
                action === 'selectNext'
                    ? 'editor.action.addSelectionToNextFindMatch'
                    : 'editor.action.selectHighlights',
            )
            ?.run();
    }
}
window.addEventListener(
    'keydown',
    (event) => {
        const key = event.key.toLowerCase(),
            consume = () => {
                event.preventDefault();
                event.stopPropagation();
            };
        if (recordingAction) {
            consume();
            if (!event.repeat) recordKeybind(event);
            return;
        }
        if (
            route === 'editor' &&
            editor.hasTextFocus() &&
            (key === 'contextmenu' || (key === 'f10' && event.shiftKey))
        ) {
            consume();
            openEditorMenuAtCursor();
            return;
        }
        if (key === 'escape' && !editorMenu.hidden) {
            consume();
            closeEditorMenu(true);
            return;
        }
        const binding = shortcutFromEvent(event),
            action =
                binding &&
                shortcutDefinitions.find(([id]) => state.prefs.keybinds[id] === binding)?.[0];
        if (action) {
            consume();
            const tabAction = [
                'newLua',
                'newJson',
                'nextTab',
                'previousTab',
                'closeTab',
                'reopenTab',
            ].includes(action);
            if (
                tabAction &&
                (nameTask ||
                    !$('#search-modal').hidden ||
                    !$('#goto-line').hidden ||
                    !$('#spaces-form').hidden)
            )
                return;
            if (event.repeat && !['nextTab', 'previousTab'].includes(action)) return;
            runShortcut(action);
            return;
        }
        if (
            route === 'editor' &&
            !nameTask &&
            $('#search-modal').hidden &&
            event.ctrlKey &&
            !event.altKey &&
            !event.shiftKey &&
            ['f', 'h'].includes(key)
        ) {
            consume();
            void openEditorFind(key === 'h');
            return;
        }
        if (key === 'escape') {
            if (themedSelectActive) {
                consume();
                closeThemedSelect(true);
            } else if (activeColorPicker) {
                consume();
                closeColorPicker(true);
            } else if (!$('#goto-line').hidden) {
                consume();
                closeGotoLine();
                editor.focus();
            } else if (!$('#spaces-form').hidden) {
                consume();
                closeSpacing();
                $('#spaces').focus();
            } else if (nameTask) {
                consume();
                closeRename();
            } else if (!$('#search-modal').hidden) closeSearch();
            else if (!$('#autorun-inline').hidden) closeAutorun();
            else if (!$('#tree-menu').hidden) {
                consume();
                closeMenu(true);
            } else if (!editorFind.hidden) {
                consume();
                closeEditorFind();
            } else if (route === 'settings') {
                consume();
                setRoute(lastWorkspaceRoute);
            } else closeMenu();
        }
    },
    true,
);
if (state.tabs.length) openScript(state.tabs.includes(state.active) ? state.active : state.tabs[0]);
else setRoute('home');
renderPanel();
void syncMcpBridge();
for (const source of state.scripts.filter(
    (s) => !s.temporary && (state.prefs.autosave || !s.dirty),
))
    void saveScript(source, false);
if (new URLSearchParams(location.search).has('smoke'))
    window.__catfoodSmoke = async () => {
        const first = script().id,
            initial = JSON.stringify(state),
            initialLogs = [...logs];
        openScript(first);
        const passed = checkScript();
        setRoute('settings');
        selectSettingsSection('editor');
        const settingsEditorVisible =
            !$('#settings-editor').hidden &&
            $('#settings-appearance').hidden &&
            !$('#editor-view').hidden &&
            $('.app-layout').inert &&
            $('.settings-shell').getAttribute('aria-modal') === 'true';
        $('#font-family').value = 'Consolas';
        $('#font-size').value = '15';
        $('#line-height').value = '24';
        applyPrefs();
        const editorPrefs =
            editor.getOption(monaco.editor.EditorOption.fontSize) === 15 &&
            editor.getOption(monaco.editor.EditorOption.lineHeight) === 24 &&
            state.prefs.fontFamily === 'Consolas';
        $('#font-family').value = 'Cascadia Mono';
        $('#font-size').value = '14';
        $('#line-height').value = '22';
        applyPrefs();
        selectSettingsSection('appearance');
        const themeTrigger = $('[data-select-for="theme-mode"]');
        themeTrigger.click();
        const dropdownOpen =
            !$('#themed-select-menu').hidden &&
            themeTrigger.getAttribute('aria-expanded') === 'true' &&
            $('#themed-select-menu [aria-selected="true"]')?.textContent.includes('Dark');
        $('#themed-select-menu [data-select-value="dark"]').click();
        themeTrigger.click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        const themedDropdown =
            dropdownOpen &&
            $('#themed-select-menu').hidden &&
            route === 'settings' &&
            themeTrigger.querySelector('.select-label').textContent === 'Dark' &&
            $('#theme-mode').hidden;
        setAccent('sage');
        const accentApplied =
            document.documentElement.dataset.accent === 'sage' &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.accent === 'sage';
        setAccent('slate');
        const zoomApplied = await setUiScale(110);
        await setUiScale(100);
        selectSettingsSection('workspace');
        const folderOpened = (await window.catfoodDesktop.openWorkspace()).ok;
        $('#closed-tab-recovery').checked = false;
        $('#closed-tab-recovery').dispatchEvent(new Event('change'));
        const recoveryOff = !state.prefs.closedTabRecovery;
        $('#closed-tab-recovery').checked = true;
        $('#closed-tab-recovery').dispatchEvent(new Event('change'));
        selectSettingsSection('keybinds');
        $('[data-bind-action="newLua"]').click();
        window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'U', ctrlKey: true, shiftKey: true }),
        );
        const rebound =
            state.prefs.keybinds.newLua === 'Ctrl+Shift+U' &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.keybinds.newLua ===
                'Ctrl+Shift+U';
        const tabsBeforeCustom = state.tabs.length;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true }));
        const oldBindingDisabled = state.tabs.length === tabsBeforeCustom;
        window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'U', ctrlKey: true, shiftKey: true }),
        );
        const customId = script().id,
            customBindingWorks =
                state.tabs.length === tabsBeforeCustom + 1 &&
                script().temporary &&
                !isJson(script());
        openScript(first);
        closeTab(customId);
        cancelPending(customId);
        models.delete(customId);
        state.scripts = state.scripts.filter((s) => s.id !== customId);
        state.closedTabs = state.closedTabs.filter((id) => id !== customId);
        state.recent = state.recent.filter((id) => id !== customId);
        persist();
        setRoute('settings');
        selectSettingsSection('keybinds');
        $('#reset-keybinds').click();
        const bindingsReset = state.prefs.keybinds.newLua === 'Ctrl+N';
        selectSettingsSection('mcp');
        const mcpSettings =
            (await window.catfoodDesktop.copyMcpConfig()).ok &&
            !$('#settings-mcp').hidden &&
            !$('#mcp-status') &&
            $('#settings-keybinds').hidden &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.settingsSection ===
                'mcp';
        selectSettingsSection('appearance');
        $('#settings-back').click();
        const settingsBack = route === 'editor';
        $('#settings-open').click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        const settingsEscape = route === 'editor';
        const settingsPreferences =
            settingsBack &&
            settingsEscape &&
            settingsEditorVisible &&
            editorPrefs &&
            accentApplied &&
            zoomApplied &&
            folderOpened &&
            recoveryOff &&
            rebound &&
            oldBindingDisabled &&
            customBindingWorks &&
            bindingsReset;
        const luaExecute = !$('#execute-script').hidden && $('#execute-script').disabled;
        const originalMapWidth = state.prefs.minimapWidth,
            initialMap = editor.getLayoutInfo().minimap.minimapWidth;
        minimapGrip.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }),
        );
        const widenedMap = editor.getLayoutInfo().minimap.minimapWidth;
        setMinimapWidth(70, true);
        const narrowedMap = editor.getLayoutInfo().minimap.minimapWidth;
        const resizeMinimap =
            widenedMap > initialMap &&
            narrowedMap < widenedMap &&
            Math.abs(narrowedMap - 70) < 3 &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.minimapWidth === 70 &&
            Math.abs(
                parseFloat(minimapGrip.style.left) -
                    (editor.getLayoutInfo().minimap.minimapLeft - 3),
            ) < 1;
        setMinimapWidth(originalMapWidth, true);
        $('#theme-toggle').click();
        await new Promise((resolve) => setTimeout(resolve, 210));
        const lightApplied =
            document.documentElement.dataset.theme === 'light' &&
            $('#theme-mode').value === 'light' &&
            getComputedStyle($('#code-editor .monaco-editor')).backgroundColor ===
                'rgb(250, 250, 250)' &&
            getComputedStyle($('.titlebar')).backgroundColor === 'rgb(236, 236, 236)' &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.theme === 'light';
        $('#theme-mode').value = 'dark';
        $('#theme-mode').dispatchEvent(new Event('change'));
        await new Promise((resolve) => setTimeout(resolve, 210));
        const themeToggle =
            lightApplied &&
            document.documentElement.dataset.theme === 'dark' &&
            getComputedStyle($('.titlebar')).backgroundColor === 'rgb(27, 27, 27)' &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.theme === 'dark';
        const originalSpacing = state.prefs.tabSize;
        $('#spaces').click();
        const spacingBounds = $('#spaces-form').getBoundingClientRect(),
            spaceButtonBounds = $('#spaces').getBoundingClientRect();
        const spacingOpened =
            !$('#spaces-form').hidden &&
            Math.abs(spacingBounds.width - spaceButtonBounds.width) < 1 &&
            spacingBounds.top >= spaceButtonBounds.top &&
            spacingBounds.bottom <= spaceButtonBounds.bottom;
        $('#spacing-value').value = '0';
        $('#spaces-form').requestSubmit();
        const spacingInvalid =
            !$('#spaces-form').hidden &&
            $('#spacing-value').getAttribute('aria-invalid') === 'true';
        $('#spacing-value').value = '2';
        $('#spaces-form').requestSubmit();
        const spacing =
            spacingOpened &&
            spacingInvalid &&
            $('#spaces-form').hidden &&
            $('#spaces').textContent === 'Spaces: 2' &&
            editor.getModel().getOptions().tabSize === 2 &&
            editor.getModel().getOptions().indentSize === 2 &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.tabSize === 2;
        setSpacing(originalSpacing);
        $('#cursor').click();
        const gotoBounds = $('#goto-line').getBoundingClientRect(),
            footerBounds = $('.workspace-footer').getBoundingClientRect(),
            cursorBounds = $('#cursor').getBoundingClientRect();
        const gotoOpened =
            !$('#goto-line').hidden &&
            gotoBounds.top >= footerBounds.top &&
            gotoBounds.bottom <= footerBounds.bottom &&
            Math.abs(gotoBounds.width - cursorBounds.width) < 1;
        const gotoField = $('#goto-position');
        gotoField.value = '999999';
        $('#goto-line').requestSubmit();
        const gotoInvalid =
            !$('#goto-line').hidden && gotoField.getAttribute('aria-invalid') === 'true';
        gotoField.value = '2:3';
        $('#goto-line').requestSubmit();
        const gotoMoved =
            $('#goto-line').hidden &&
            editor.getPosition().lineNumber === 2 &&
            editor.getPosition().column === 3 &&
            $('#cursor').textContent === 'Ln 2, Col 3';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', ctrlKey: true }));
        const gotoShortcut = !$('#goto-line').hidden;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        const goToLine =
            gotoOpened && gotoInvalid && gotoMoved && gotoShortcut && $('#goto-line').hidden;
        $('#new-tab').click();
        const luaId = script().id;
        const instantLua =
            script().temporary &&
            script().name.endsWith('.lua') &&
            editor.getModel().getLanguageId() === 'lua' &&
            script().content === 'print("Hello World!")\n' &&
            $('#tree-menu').hidden;
        const initialName = script().name;
        modelFor(script()).setValue('-- Retained temporary draft');
        const secondLua = newScript();
        const secondName = script().name;
        closeTab(luaId);
        const reusedLua = newScript();
        const reusedName = script().name;
        openScript(luaId);
        const reopenedName = script().name;
        const untitledReuse =
            initialName === 'untitled-1.lua' &&
            secondName === 'untitled-2.lua' &&
            reusedName === initialName &&
            reopenedName === 'untitled-3.lua' &&
            script().content === '-- Retained temporary draft';
        const temporaryFixtures = [luaId, secondLua, reusedLua];
        openScript(first);
        await new Promise((resolve) => setTimeout(resolve, 0)); // Let Monaco release model references before fixture disposal.
        for (const id of temporaryFixtures) {
            closeTab(id);
            cancelPending(id);
            models.get(id).dispose();
            models.delete(id);
        }
        state.scripts = state.scripts.filter((s) => !temporaryFixtures.includes(s.id));
        state.recent = state.recent.filter((id) => !temporaryFixtures.includes(id));
        persist();
        openScript(first);
        const shortcut = (key, shiftKey = false) =>
            window.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key,
                    ctrlKey: true,
                    shiftKey,
                    bubbles: true,
                    cancelable: true,
                }),
            );
        shortcut('n');
        const shortcutLua = script().id,
            createdLua = script().temporary && !isJson(script());
        modelFor(script()).setValue('-- Keyboard shortcut draft');
        shortcut('n', true);
        const shortcutJson = script().id,
            createdJson = script().temporary && isJson(script());
        shortcut('Tab', true);
        const reversed = state.active === shortcutLua;
        shortcut('Tab');
        const forward = state.active === shortcutJson;
        shortcut('Tab');
        const cycledHome = route === 'home';
        shortcut('Tab');
        const cycledFirst = route === 'editor' && state.active === first;
        openScript(shortcutLua);
        shortcut('w');
        const shortcutClosed =
            !state.tabs.includes(shortcutLua) && state.closedTabs.at(-1) === shortcutLua;
        shortcut('t', true);
        const shortcutReopened =
            state.active === shortcutLua &&
            script().content === '-- Keyboard shortcut draft' &&
            !state.closedTabs.includes(shortcutLua);
        $('#tabs [data-order-tab="' + shortcutJson + '"]').dispatchEvent(
            new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }),
        );
        const middleClosed = !state.tabs.includes(shortcutJson) && state.active === shortcutLua;
        toggleTabPin(shortcutLua);
        shortcut('w');
        $('#tabs [data-order-tab="' + shortcutLua + '"]').dispatchEvent(
            new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }),
        );
        const shortcutPinsProtected = state.tabs.includes(shortcutLua) && isPinned(shortcutLua);
        toggleTabPin(shortcutLua);
        openScript(first);
        closeTab(shortcutLua);
        const shortcutFixtures = [shortcutLua, shortcutJson];
        for (const id of shortcutFixtures) {
            cancelPending(id);
            models.delete(id);
        }
        state.scripts = state.scripts.filter((s) => !shortcutFixtures.includes(s.id));
        state.recent = state.recent.filter((id) => !shortcutFixtures.includes(id));
        state.closedTabs = state.closedTabs.filter((id) => !shortcutFixtures.includes(id));
        renderTabs();
        persist();
        openScript(first);
        const keyboardShortcuts =
            createdLua &&
            createdJson &&
            reversed &&
            forward &&
            cycledHome &&
            cycledFirst &&
            shortcutClosed &&
            shortcutReopened &&
            middleClosed &&
            shortcutPinsProtected;
        $('#new-tab').dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
        );
        const instantJson = $('#tree-menu').hidden;
        const jsonId = script().id,
            jsonModel = editor.getModel();
        const jsonLanguage =
            jsonModel.getLanguageId() === 'json' &&
            script().name.endsWith('.json') &&
            JSON.parse(jsonModel.getValue()).message === 'Hello World!';
        const jsonExecuteHidden = $('#execute-script').hidden;
        const fileForward = $('#code-editor').getAnimations()[0];
        jsonModel.setValue('{"enabled":true,"count":2}');
        await new Promise((resolve) => setTimeout(resolve, 250));
        const jsonAction = editor.getAction('editor.action.formatDocument');
        await jsonAction.run();
        const nativeJsonFormat = jsonModel.getValue().includes('\n    "enabled": true');
        jsonModel.setValue('{"enabled":true,"count":2}');
        window.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'F',
                altKey: true,
                shiftKey: true,
                cancelable: true,
            }),
        );
        const jsonFormat =
            nativeJsonFormat &&
            jsonModel.getValue().replace(/\r\n/g, '\n') ===
                '{\n    "enabled": true,\n    "count": 2\n}';
        jsonModel.setValue('{"color":"#00FF00"}');
        const jsonColors = colorLiterals.provideDocumentColors(jsonModel);
        const jsonColorSupport =
            jsonColors.length === 1 &&
            jsonColors[0].color.green === 1 &&
            jsonModel.getValueInRange(jsonColors[0].range) === '#00FF00';
        const jsonTokens = monaco.editor.tokenize('{"enabled":true}', 'json')[0];
        const jsonHighlight =
            jsonTokens.some((t) => t.type === 'string.key.json') &&
            jsonTokens.some((t) => t.type === 'keyword.json');
        jsonModel.setValue('{}');
        editor.setPosition({ lineNumber: 1, column: 2 });
        editor.trigger('keyboard', 'type', { text: '\n' });
        const jsonIndent =
            jsonModel.getLineContent(2) === '    ' && jsonModel.getLineContent(3) === '}';
        jsonModel.setValue('{"enabled":}');
        const jsonInvalid = !checkScript(script(), false) && problems.some((p) => p.id === jsonId);
        jsonModel.setValue('{"enabled":true}');
        const jsonValid = checkScript(script(), false);
        await saveAndCheck();
        const jsonSaved =
            script().name === 'sample.json' &&
            !script().temporary &&
            $('#file-list').textContent.includes('sample.json');
        const jsonRow = $('#file-list [data-file="' + jsonId + '"]');
        jsonRow.dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 100 }),
        );
        const jsonIconColor = getComputedStyle(jsonRow.querySelector('.json-file-icon')).color;
        const jsonTint =
            jsonIconColor === 'rgb(195, 157, 120)' &&
            getComputedStyle($('#tabs .tab.active .json-file-icon')).color === jsonIconColor;
        const jsonActions =
            Boolean($('[data-context="reveal"]')) &&
            !$('[data-context="autorun"]') &&
            !$('[data-context="config"]');
        closeMenu();
        const json = Boolean(
            jsonTint &&
                instantJson &&
                jsonLanguage &&
                jsonFormat &&
                jsonHighlight &&
                jsonIndent &&
                jsonInvalid &&
                jsonValid &&
                jsonSaved &&
                jsonActions,
        );
        openScript(first);
        const fileBack = $('#code-editor').getAnimations()[0];
        const tabMotion = $('#tabs .tab.active .tab-open').getAnimations()[0],
            statusMotion = $('#status-document').getAnimations()[0];
        const chromeSwitch =
            reduceMotion() ||
            Boolean(
                tabMotion &&
                    statusMotion &&
                    Number(tabMotion.effect.getKeyframes()[0].opacity) === 0.88 &&
                    statusMotion.effect.getKeyframes()[0].transform === undefined &&
                    statusMotion.effect.getKeyframes()[0].filter === undefined &&
                    statusMotion.effect.getTiming().duration === 110,
            );
        const scriptSwitch =
            reduceMotion() ||
            Boolean(
                fileForward &&
                    fileBack &&
                    fileForward.effect.getKeyframes()[0].transform === 'translateX(8px)' &&
                    fileBack.effect.getKeyframes()[0].transform === 'translateX(-8px)' &&
                    fileBack.effect.getKeyframes()[0].filter === 'blur(1px)' &&
                    fileBack.effect.getTiming().duration === 180,
            );
        function simulateOrderDrag(from, to, after = false, inside = false) {
            const dataTransfer = new DataTransfer(),
                bounds = to.getBoundingClientRect(),
                tab = Boolean(to.closest('#tabs,#panel-tabs'));
            const clientX = tab ? (after ? bounds.right - 1 : bounds.left + 1) : bounds.left + 1,
                clientY = inside
                    ? (bounds.top + bounds.bottom) / 2
                    : tab
                      ? bounds.top + 1
                      : after
                        ? bounds.bottom - 1
                        : bounds.top + 1;
            from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
            to.dispatchEvent(
                new DragEvent('dragover', {
                    bubbles: true,
                    cancelable: true,
                    dataTransfer,
                    clientX,
                    clientY,
                }),
            );
            to.dispatchEvent(
                new DragEvent('drop', {
                    bubbles: true,
                    cancelable: true,
                    dataTransfer,
                    clientX,
                    clientY,
                }),
            );
            from.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer }));
        }
        const priorTabs = [...state.tabs],
            priorExplorer = { ...state.explorerOrder };
        const tabFor = (id) => $('#tabs [data-order-tab="' + id + '"]'),
            rowFor = (id) => $('#file-list [data-file="' + id + '"]');
        simulateOrderDrag(tabFor(jsonId), tabFor(first));
        const tabsReordered =
            state.tabs[0] === jsonId &&
            state.active === first &&
            $('.tab-bar').firstElementChild.id === 'home-tab' &&
            !$('#home-tab').draggable;
        simulateOrderDrag(tabFor(jsonId), $('#home-tab'));
        const homePinned =
            state.tabs[0] === jsonId && $('.tab-bar').firstElementChild.id === 'home-tab';
        const beforeParent = script().folderId ?? null;
        simulateOrderDrag(rowFor(jsonId), rowFor(first));
        const treeReordered =
            treeChildren(null)[0].item.id === jsonId &&
            state.scripts.find((f) => f.id === jsonId).folderId === null &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).explorerOrder['$root'][0] ===
                jsonId;
        const dragOrdering =
            tabsReordered &&
            homePinned &&
            treeReordered &&
            (script().folderId ?? null) === beforeParent;
        state.tabs = priorTabs;
        state.explorerOrder = priorExplorer;
        persist();
        renderFiles();
        renderTabs();
        await openExistingFiles();
        const importedItem = script(),
            importedId = importedItem.id;
        const importedFile =
            importedItem.name === 'import-fixture.lua' &&
            importedItem.content === 'print("Imported file")' &&
            !importedItem.temporary;
        await duplicateWorkspaceFile(importedId);
        const duplicateId = script().id;
        const duplicatedFile =
            duplicateId !== importedId &&
            script().name === 'import-fixture-copy.lua' &&
            script().content === importedItem.content;
        openSearch('content');
        $('#search-input').value = 'Imported file';
        renderSearch();
        const match = $('#search-results [data-file="' + importedId + '"]');
        const searchedFiles = Boolean(match && match.dataset.searchLine === '1');
        if (match) openSearchResult(match);
        await deleteWorkspaceFile(duplicateId);
        await deleteWorkspaceFile(importedId);
        const deletedFiles =
            !state.scripts.some((s) => s.id === duplicateId || s.id === importedId) &&
            !state.tabs.includes(duplicateId) &&
            !state.tabs.includes(importedId);
        const fileManagement = importedFile && duplicatedFile && searchedFiles && deletedFiles;
        openScript(first);
        const saveAsFixture = newScript(null);
        const saveAsTab = $('#tabs [data-file="' + saveAsFixture + '"]');
        saveAsTab.dispatchEvent(
            new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: 300,
                clientY: 48,
            }),
        );
        $('[data-context="save"]').click();
        for (let i = 0; i < 60 && saveAsPending.has(saveAsFixture); i++)
            await new Promise((resolve) => setTimeout(resolve, 25));
        const nativeDoc = state.scripts.find((s) => s.id === saveAsFixture),
            nativeFolder = state.folders.find((f) => f.id === nativeDoc?.folderId);
        const nativeSaveAs = Boolean(
            nativeDoc &&
                !nativeDoc.temporary &&
                nativeDoc.name.startsWith('native-save-') &&
                nativeFolder?.name === 'Save As Test' &&
                rowFor(saveAsFixture) &&
                $('#rename-modal').hidden,
        );
        closeTab(saveAsFixture);
        cancelPending(saveAsFixture);
        await new Promise((resolve) => setTimeout(resolve, 0));
        models.get(saveAsFixture).dispose();
        models.delete(saveAsFixture);
        state.scripts = state.scripts.filter((s) => s.id !== saveAsFixture);
        state.folders = state.folders.filter((f) => f.id !== nativeFolder?.id);
        state.recent = state.recent.filter((id) => id !== saveAsFixture);
        persist();
        openScript(first);
        selectedFolder = null;
        openNameTask('newFolder', null, null);
        $('#rename-input').value = 'Smoke folder';
        renameScript();
        const folder = state.folders.find((f) => f.name === 'Smoke folder');
        const folderCreated = Boolean(folder);
        const test = newScript(folder.id);
        const temporary =
            script().temporary &&
            !$('#file-list').textContent.includes('untitled') &&
            $('#tabs').textContent.includes('untitled');
        const newline = modelFor(script()).getValue().endsWith('\n');
        const tempModel = modelFor(script());
        tempModel.setValue('local tint = "#FF0000"\nlocal packed = 0x80FF0000');
        editor.setPosition({ lineNumber: 1, column: 1 });
        editor.revealLine(1);
        editor.render(true);
        const luaColors = colorLiterals.provideDocumentColors(tempModel);
        const editColor = colorLiterals.provideColorPresentations(tempModel, {
            range: luaColors[0].range,
            color: { red: 0, green: 0, blue: 1, alpha: 1 },
        })[0];
        let swatch;
        for (let attempt = 0; attempt < 15 && !swatch; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 100));
            editor.render(true);
            swatch = $('#code-editor .colorpicker-color-decoration');
        }
        if (swatch) {
            const bounds = swatch.getBoundingClientRect(),
                clientX = bounds.left + bounds.width / 2,
                clientY = bounds.top + bounds.height / 2;
            swatch.dispatchEvent(
                new MouseEvent('mousedown', {
                    bubbles: true,
                    cancelable: true,
                    button: 0,
                    buttons: 1,
                    clientX,
                    clientY,
                }),
            );
            swatch.dispatchEvent(
                new MouseEvent('mouseup', {
                    bubbles: true,
                    cancelable: true,
                    button: 0,
                    clientX,
                    clientY,
                }),
            );
        }
        await new Promise((resolve) => setTimeout(resolve, 350));
        const pickerVisible = !$('#custom-color-picker').hidden && !$('#color-alpha').hidden;
        if (pickerVisible) {
            $('#color-hex').value = '#0000FF';
            $('#color-hex').dispatchEvent(new Event('input'));
            $('#color-apply').click();
        }
        const pickedColor = tempModel.getLineContent(1);
        const colorChanged =
            /^local tint = "#[0-9A-F]{6}"$/.test(pickedColor) &&
            pickedColor !== 'local tint = "#FF0000"';
        const colorPicker = Boolean(
            jsonColorSupport &&
                luaColors.length === 2 &&
                editColor.label === '#0000FF' &&
                swatch &&
                pickerVisible &&
                colorChanged,
        );
        if (!colorPicker)
            console.warn(
                'Color picker test',
                JSON.stringify({
                    jsonColorSupport,
                    luaColors,
                    editColor,
                    swatch: Boolean(swatch),
                    pickerVisible,
                    colorChanged,
                    pickedColor,
                }),
            );
        editor.getContribution('editor.contrib.hover')?.hideContentHover();
        tempModel.setValue('local token = 1\nprint(token)\nprint(token)');
        editor.setSelection(new monaco.Selection(1, 7, 1, 12));
        editor.focus();
        window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'D', ctrlKey: true, cancelable: true }),
        );
        await new Promise((resolve) => setTimeout(resolve, 30));
        const selectedNext = editor.getSelections().length === 2;
        window.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'L',
                ctrlKey: true,
                shiftKey: true,
                cancelable: true,
            }),
        );
        await new Promise((resolve) => setTimeout(resolve, 30));
        const selectedAll = editor.getSelections().length === 3;
        editor.trigger('keyboard', 'type', { text: 'value' });
        const multiSelection =
            selectedNext &&
            selectedAll &&
            editor.getOption(monaco.editor.EditorOption.multiCursorModifier) === 'ctrlKey' &&
            tempModel.getValue() === 'local value = 1\nprint(value)\nprint(value)';
        if (!multiSelection)
            console.warn(
                'Multi selection test',
                JSON.stringify({
                    selectedNext,
                    selectedAll,
                    value: tempModel.getValue(),
                    modifier: editor.getOption(monaco.editor.EditorOption.multiCursorModifier),
                }),
            );
        editor.setPosition({ lineNumber: 1, column: 1 });
        const intelligenceSource =
            'local count = 2\nlocal function total(a, b)\n    return a + b\nend\nprint(total(count, 3))';
        tempModel.setValue(intelligenceSource);
        const localSuggestions = luaIntelligence.completions.provideCompletionItems(tempModel, {
            lineNumber: 5,
            column: 7,
        }).suggestions;
        const localCompletion =
            localSuggestions.some((s) => s.label === 'total') &&
            localSuggestions.some((s) => s.label === 'count');
        const localDefinition = luaIntelligence.definitions.provideDefinition(tempModel, {
            lineNumber: 5,
            column: 8,
        });
        const localHover = luaIntelligence.hover.provideHover(tempModel, {
            lineNumber: 5,
            column: 8,
        });
        const localSignature = luaIntelligence.signature.provideSignatureHelp(tempModel, {
            lineNumber: 5,
            column: 19,
        });
        tempModel.setValue('local count = 2\nmath.c');
        const libraryCompletion = luaIntelligence.completions
            .provideCompletionItems(tempModel, { lineNumber: 2, column: 7 })
            .suggestions.some((s) => s.label === 'ceil');
        tempModel.setValue(intelligenceSource);
        editor.setPosition({ lineNumber: 5, column: 8 });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F12', cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 180));
        const jumped = editor.getPosition().lineNumber === 2;
        const previousPanel = panel,
            previousCollapsed = collapsed;
        addLog('[string "Catfood"]:2: fixture runtime error', 'error', {
            id: test,
            version: tempModel.getVersionId(),
            line: 2,
        });
        panel = 'console';
        collapsed = false;
        renderPanel();
        editor.setPosition({ lineNumber: 1, column: 1 });
        $('#panel-body [data-log-source]')?.click();
        const runtimeNavigation = state.active === test && editor.getPosition().lineNumber === 2;
        logs.pop();
        panel = previousPanel;
        collapsed = previousCollapsed;
        renderPanel();
        const luaIntellisense =
            runtimeNavigation &&
            localCompletion &&
            localDefinition?.range.startLineNumber === 2 &&
            localHover?.contents[0].value.includes('total(a, b)') &&
            localSignature?.value.activeParameter === 1 &&
            libraryCompletion &&
            jumped &&
            editor.getAction('editor.action.triggerSuggest')?.isSupported();
        if (!luaIntellisense)
            console.warn(
                'IntelliSense smoke',
                JSON.stringify({
                    localCompletion,
                    definition: localDefinition?.range.startLineNumber,
                    hover: localHover?.contents[0].value,
                    signature: localSignature?.value.activeParameter,
                    libraryCompletion,
                    jumped,
                    position: editor.getPosition(),
                    suggest: editor.getAction('editor.action.triggerSuggest')?.isSupported(),
                }),
            );
        const lifecycleLogs = logs.slice(),
            oldAttached = runtimeAttached,
            oldApi = runtimeApiVersion,
            oldBusy = runtimeBusy;
        runtimeAttached = true;
        runtimeApiVersion = 5;
        runtimeBusy = true;
        runningScripts.set(test, {
            id: 123,
            name: 'Fixture script',
            version: tempModel.getVersionId(),
        });
        updateStatus();
        const stopAvailable =
            !$('#stop-script').hidden &&
            !$('#stop-script').disabled &&
            $('#execute-script').disabled &&
            !$('#stop-all-scripts').hidden;
        $('#stop-script').click();
        const stopPending =
            $('#stop-script').disabled && $('#stop-script').textContent === 'Stopping...';
        for (let i = 0; i < 30 && runningScripts.has(test); i++)
            await new Promise((resolve) => setTimeout(resolve, 20));
        const stopAcknowledged = !runningScripts.has(test) && $('#stop-script').hidden;
        runningScripts.set(test, {
            id: 124,
            name: 'Fixture script',
            version: tempModel.getVersionId(),
        });
        scriptUpdates({
            events: [
                {
                    id: 124,
                    documentId: test,
                    name: 'Fixture script',
                    version: tempModel.getVersionId(),
                    state: 'failed',
                    running: false,
                    output: '[string "Catfood"]:2: callback failure',
                },
            ],
        });
        const callbackFailure =
            !runningScripts.has(test) &&
            logs.some((log) => log.message.includes('callback failure') && log.source?.line === 2);
        runtimeOutput('x\n'.repeat(40000), 'info');
        for (let i = 0; i < 10; i++) runtimeOutput('x'.repeat(64000), 'info');
        const outputBounded =
            logs.length <= 150 && logs.reduce((sum, log) => sum + log.message.length, 0) <= 262144;
        runtimeAttached = true;
        runtimeApiVersion = 8;
        runtimeBusy = false;
        updateStatus();
        const reloadAvailable = !$('#reload-runtime').hidden && !$('#reload-runtime').disabled;
        runtimeBusy = true;
        updateStatus();
        const reloadBusy = $('#reload-runtime').disabled;
        runtimeBusy = false;
        runtimeApiVersion = 7;
        updateStatus();
        const reloadLegacyHidden = $('#reload-runtime').hidden;
        const reloadGuard = await window.catfoodDesktop.reloadRuntime();
        const scriptLifecycle =
            stopAvailable &&
            stopPending &&
            stopAcknowledged &&
            callbackFailure &&
            outputBounded &&
            reloadAvailable &&
            reloadBusy &&
            reloadLegacyHidden &&
            !reloadGuard.ok &&
            reloadGuard.error.includes('smoke test');
        logs.splice(0, logs.length, ...lifecycleLogs);
        runtimeAttached = oldAttached;
        runtimeApiVersion = oldApi;
        runtimeBusy = oldBusy;
        updateStatus();
        renderPanel();
        tempModel.setValue(
            'local count=2\nlocal function total(a,b)\nreturn a+b\nend\nprint(total(count,3))',
        );
        window.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'F',
                altKey: true,
                shiftKey: true,
                cancelable: true,
            }),
        );
        const luaFormatted =
            tempModel.getValue() ===
            'local count = 2\nlocal function total(a, b)\n    return a + b\nend\nprint(total(count, 3))';
        window.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'O',
                ctrlKey: true,
                shiftKey: true,
                cancelable: true,
            }),
        );
        const outlineEntry = $('#search-results [data-symbol-line="2"]');
        const outlineFound =
            searchMode === 'outline' && outlineEntry?.textContent.includes('total');
        outlineEntry?.click();
        const symbolOutline = Boolean(
            outlineFound && editor.getPosition().lineNumber === 2 && $('#search-modal').hidden,
        );
        editor.setPosition({ lineNumber: 5, column: 14 });
        window.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'R',
                ctrlKey: true,
                shiftKey: true,
                cancelable: true,
            }),
        );
        const symbolSelected =
            searchMode === 'renameSymbol' && $('#search-input').value === 'count';
        $('#search-input').value = 'amount';
        renderSearch();
        $('#search-results [data-symbol-rename]')?.click();
        const symbolRename = Boolean(
            symbolSelected &&
                tempModel.getValue().includes('local amount = 2') &&
                tempModel.getValue().includes('total(amount, 3)'),
        );
        window.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'P',
                ctrlKey: true,
                shiftKey: true,
                cancelable: true,
            }),
        );
        $('#search-input').value = 'format document';
        renderSearch();
        const formatCommand = $('#search-results [data-command="format"]');
        const commandPalette = Boolean(
            searchMode === 'commands' && !$('#search-modal').hidden && formatCommand,
        );
        formatCommand?.click();
        tempModel.setValue(
            'local count=1\nlocal function f(count) return count end\nprint(count)\n-- count',
        );
        editor.setPosition({ lineNumber: 1, column: 8 });
        window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'F12', shiftKey: true, cancelable: true }),
        );
        const referencesRows = [...$('#search-results').querySelectorAll('[data-reference-line]')];
        const scopeCorrect =
            searchMode === 'references' &&
            referencesRows.length === 2 &&
            referencesRows[0].textContent.includes('Declaration') &&
            referencesRows[1].dataset.referenceLine === '3';
        referencesRows[1]?.click();
        const findAllReferences =
            scopeCorrect && editor.getPosition().lineNumber === 3 && $('#search-modal').hidden;
        const viewFixture = [
            'local function fold()',
            '    print("folded")',
            'end',
            ...Array.from({ length: 150 }, (_, i) => 'local value' + i + ' = ' + i),
        ].join('\n');
        tempModel.setValue(viewFixture);
        editor.setPosition({ lineNumber: 1, column: 1 });
        const viewFolding = editor.getContribution('editor.contrib.folding');
        await viewFolding.getFoldingModel();
        await editor.getAction('editor.fold').run();
        editor.setPosition({ lineNumber: 85, column: 9 });
        editor.setScrollTop(1050, monaco.editor.ScrollType.Immediate);
        await new Promise((resolve) => setTimeout(resolve, 260));
        const scrollBefore = editor.getScrollTop(),
            savedView = JSON.parse(localStorage.getItem('catfood-workspace-v1')).editorViews[test];
        const hadFold = Boolean(
            savedView?.contributionsState?.[foldingContribution]?.collapsedRegions?.some(
                (r) => r.startLineNumber === 1 && r.isCollapsed,
            ),
        );
        openScript(first);
        openScript(test);
        await editor.getContribution('editor.contrib.folding').getFoldingModel();
        await new Promise((resolve) => setTimeout(resolve, 230));
        const restoredView = editor.saveViewState(),
            foldRestored = Boolean(
                restoredView?.contributionsState?.[foldingContribution]?.collapsedRegions?.some(
                    (r) => r.startLineNumber === 1 && r.isCollapsed,
                ),
            );
        const editorViewPersistence = Boolean(
            hadFold &&
                foldRestored &&
                scrollBefore > 0 &&
                Math.abs(editor.getScrollTop() - scrollBefore) < 2 &&
                !('cursorState' in savedView) &&
                editor.getPosition().lineNumber === 1,
        );
        if (!editorViewPersistence)
            console.warn(
                'View persistence test',
                JSON.stringify({
                    hadFold,
                    foldRestored,
                    scrollBefore,
                    scrollAfter: editor.getScrollTop(),
                    savedView,
                    position: editor.getPosition(),
                }),
            );
        tempModel.setValue('if true then');
        editor.setPosition({ lineNumber: 1, column: tempModel.getLineMaxColumn(1) });
        editor.trigger('keyboard', 'type', { text: '\n' });
        const blockIndent = tempModel.getLineContent(2) === '    ';
        for (const letter of 'end') editor.trigger('keyboard', 'type', { text: letter });
        const dedent = tempModel.getLineContent(2) === 'end';
        tempModel.setValue('local function example()');
        editor.setPosition({ lineNumber: 1, column: tempModel.getLineMaxColumn(1) });
        editor.trigger('keyboard', 'type', { text: '\n' });
        const functionIndent = tempModel.getLineContent(2) === '    ';
        tempModel.setValue('local t = {}');
        editor.setPosition({ lineNumber: 1, column: tempModel.getLineMaxColumn(1) - 1 });
        editor.trigger('keyboard', 'type', { text: '\n' });
        const tableIndent =
            tempModel.getLineContent(2) === '    ' && tempModel.getLineContent(3) === '}';
        const indentation = blockIndent && dedent && functionIndent && tableIndent;
        tempModel.setValue('if true then\n    print("example")\nend\n');
        editor.setPosition({ lineNumber: 1, column: 1 });
        const foldingController = editor.getContribution('editor.contrib.folding');
        await foldingController?.getFoldingModel();
        editor.render(true);
        await new Promise((resolve) => setTimeout(resolve, 400));
        const beforeFold = $('#code-editor').querySelector(foldCarets);
        if (beforeFold) animateFoldCaret(beforeFold);
        await editor.getAction('editor.fold').run();
        editor.render(true);
        await new Promise((resolve) => setTimeout(resolve, 100));
        const afterFold = $('#code-editor').querySelector('.codicon-folding-collapsed');
        const foldCaret = Boolean(
            beforeFold &&
                afterFold &&
                parseFloat(getComputedStyle(afterFold).fontSize) <= 9 &&
                (matchMedia('(prefers-reduced-motion: reduce)').matches ||
                    afterFold.getAnimations().length > 0),
        );
        const foldContent =
            reduceMotion() ||
            [...$('#code-editor').querySelectorAll('.view-lines,.view-line')].some((el) =>
                el.getAnimations().some((a) => a.effect?.getTiming().duration === 15),
            );
        tempModel.setValue('-- New Lua script\n');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
        for (let i = 0; i < 60 && saveAsPending.has(test); i++)
            await new Promise((resolve) => setTimeout(resolve, 25));
        const renamed =
            $('#rename-modal').hidden &&
            $('#inline-rename').hidden &&
            !script().temporary &&
            script().name === 'test-draft.lua';
        const nested =
            script().folderId === folder.id &&
            $('#file-list').textContent.includes('test-draft.lua');
        const fileRow = () => $('#file-list [data-file="' + test + '"]');
        fileRow().dispatchEvent(
            new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: 50,
                clientY: 100,
            }),
        );
        $('[data-context="rename"]').click();
        const renameField = $('#inline-name-input'),
            sidebarInline =
                !$('#inline-rename').hidden &&
                $('#rename-modal').hidden &&
                renameField === document.activeElement &&
                renameField.selectionStart === 0 &&
                renameField.selectionEnd === 'test-draft'.length;
        renameField.value = 'test-draft-renamed';
        await renameScript();
        const renamedInPlace =
            script().name === 'test-draft-renamed.lua' && $('#inline-rename').hidden;
        $('#tabs [data-file="' + test + '"]').focus();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2' }));
        const tabInline =
            !$('#inline-rename').hidden &&
            nameTask.origin === 'tab' &&
            renameField.selectionEnd === 'test-draft-renamed'.length;
        renameField.value = 'test-draft.lua';
        await renameScript();
        $('#file-list [data-folder="' + folder.id + '"]').dispatchEvent(
            new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: 35,
                clientY: 95,
            }),
        );
        $('[data-context="rename"]').click();
        const folderInline =
            !$('#inline-rename').hidden &&
            renameField.selectionEnd === folder.name.length &&
            nameTask.type === 'folder';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        const inlineRename =
            sidebarInline &&
            renamedInPlace &&
            tabInline &&
            folderInline &&
            $('#inline-rename').hidden &&
            script().name === 'test-draft.lua';
        const folderItem = () => workspaceControl('#file-list', 'folder', folder.id),
            activeTab = () => workspaceControl('#tabs', 'file', test);
        folderItem().click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2' }));
        const folderF2 = nameTask?.type === 'folder' && nameTask.origin === 'tree';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        if (!folder.expanded) folderItem().click();
        fileRow().click();
        renderFiles();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2' }));
        const sidebarF2 = nameTask?.id === test && nameTask.origin === 'tree';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        activeTab().click();
        renderTabs();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2' }));
        const tabF2 = nameTask?.id === test && nameTask.origin === 'tab';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        editor.focus();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2' }));
        const editorF2 = nameTask?.id === test && nameTask.origin === 'tab';
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        const renameFocus = folderF2 && sidebarF2 && tabF2 && editorF2;
        const rootOrderBeforeFolder = { ...state.explorerOrder };
        simulateOrderDrag($('#file-list [data-folder="' + folder.id + '"]'), rowFor(first), true);
        const rootIds = treeChildren(null).map(({ item }) => item.id);
        const folderReordered =
            rootIds.indexOf(folder.id) === rootIds.indexOf(first) + 1 &&
            state.folders.find((f) => f.id === folder.id).parentId === null;
        const folderOrdering =
            folderReordered &&
            script().folderId === folder.id &&
            treeChildren(folder.id).some(({ item }) => item.id === test);
        state.explorerOrder = rootOrderBeforeFolder;
        persist();
        renderFiles();
        const waitMove = async () => {
            for (let i = 0; i < 40 && movingFiles.has(test); i++)
                await new Promise((resolve) => setTimeout(resolve, 25));
        };
        simulateOrderDrag(rowFor(test), rowFor(first));
        await waitMove();
        const movedIds = treeChildren(null).map(({ item }) => item.id);
        const movedToRoot =
            script().folderId === null && movedIds.indexOf(test) === movedIds.indexOf(first) - 1;
        const destination = state.folders.find((f) => f.id === folder.id);
        destination.expanded = false;
        renderFiles();
        const folderRow = () => $('#file-list [data-folder="' + folder.id + '"]');
        simulateOrderDrag(rowFor(test), folderRow(), false, true);
        await waitMove();
        const movedInside =
            script().folderId === folder.id && destination.expanded && Boolean(rowFor(test));
        simulateOrderDrag(rowFor(test), folderRow(), true);
        await waitMove();
        const edgeIds = treeChildren(null).map(({ item }) => item.id);
        const movedOutByEdge =
            script().folderId === null && edgeIds.indexOf(test) === edgeIds.indexOf(folder.id) + 1;
        simulateOrderDrag(rowFor(test), folderRow(), false, true);
        await waitMove();
        const dragMove =
            movedToRoot &&
            movedInside &&
            movedOutByEdge &&
            script().folderId === folder.id &&
            destination.expanded &&
            Boolean(rowFor(test)) &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).scripts.find(
                (f) => f.id === test,
            ).folderId === folder.id;
        setAutosave(false);
        modelFor(script()).setValue('local z = 9');
        await new Promise((resolve) => setTimeout(resolve, 720));
        const draftStayed = script().dirty && checks.get(test)?.success === true;
        await saveAndCheck();
        const manualWhenOff = draftStayed && !script().dirty;
        setAutosave(true);
        modelFor(script()).setValue('local =');
        const waiting = pending.has(test) && script().dirty;
        await new Promise((resolve) => setTimeout(resolve, 700));
        for (let attempt = 0; attempt < 20 && (script().dirty || pending.has(test)); attempt++)
            await new Promise((resolve) => setTimeout(resolve, 100));
        const failed = checks.get(test)?.success === false;
        const saved = !script().dirty;
        const autosave = waiting && failed && saved && !pending.has(test);
        modelFor(script()).setValue('local x = 1');
        await saveAndCheck();
        const manual = checks.get(test)?.success === true && !script().dirty;
        await openHistory(test);
        const historyEntry = $('#search-results [data-version]');
        const historyFound = searchMode === 'history' && Boolean(historyEntry);
        if (historyEntry) await restoreHistory(historyEntry.dataset.version);
        const historyRestored = script().content === 'local =';
        if (historyRestored) {
            editor.trigger('keyboard', 'undo', null);
            await saveAndCheck();
        }
        const localHistory = historyFound && historyRestored && script().content === 'local x = 1';
        const row = [...document.querySelectorAll('[data-file]')].find(
            (el) => el.dataset.file === test && el.closest('#file-list'),
        );
        row.dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 100 }),
        );
        const fileMenuStyled =
            Boolean($('#tree-menu .menu-separator')) &&
            [...$('#tree-menu').querySelectorAll('button')].every((button) =>
                button.querySelector('.ui-icon'),
            );
        const revealAction = $('[data-context="reveal"]');
        const revealMenu = Boolean(revealAction) && !$('[data-context="move"]');
        const revealResult = await window.catfoodDesktop.revealSource(sourceRecord(script()));
        const revealed = revealMenu && revealResult.ok;
        const addAutorun = $('[data-context="autorun"]');
        addAutorun.click();
        const inlineOpen =
            !$('#autorun-inline').hidden && !$('#autorun-session') && route === 'editor';
        $('#autorun-version').value = '1.8.9';
        $('#autorun-client').value = 'Example client';
        $('#autorun-save').click();
        const entry = state.autoruns.find((a) => a.scriptId === test),
            autorunRow = $('#autorun-list [data-autorun]');
        const autorun =
            inlineOpen &&
            entry?.conditions.version === '1.8.9' &&
            entry.conditions.client === 'Example client' &&
            !('session' in entry.conditions) &&
            Boolean(autorunRow);
        autorunRow.click();
        const previousAutoruns = [...state.autoruns];
        openAutorun(first);
        $('#autorun-version').value = '1.20';
        saveAutorun();
        const autorunFor = (id) => $('#autorun-list [data-autorun="' + id + '"]');
        simulateOrderDrag(autorunFor(first), autorunFor(test));
        const autorunOrdering =
            state.autoruns[0].scriptId === first &&
            state.autoruns[0].conditions.version === '1.20' &&
            state.autoruns[1].conditions.version === '1.8.9';
        state.autoruns = previousAutoruns;
        persist();
        renderAutoruns();
        const refreshedRow = [...document.querySelectorAll('#file-list [data-file]')].find(
            (el) => el.dataset.file === test,
        );
        refreshedRow.dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 100 }),
        );
        const configAction = $('[data-context="config"]');
        const context = Boolean(configAction);
        configAction.click();
        const configId = script().id,
            configModel = editor.getModel();
        const configOpened =
            route === 'editor' &&
            script().configFor === test &&
            configModel.getLanguageId() === 'json' &&
            $('#tabs .tab.active .json-file-icon') &&
            !$('#file-list [data-file="' + configId + '"]') &&
            $('#execute-script').hidden;
        configModel.setValue('{"enabled":false}');
        await saveAndCheck();
        const configSaved =
            JSON.parse(state.configs[test]).enabled === false &&
            (
                await window.catfoodDesktop.revealConfig({
                    scriptId: test,
                    content: state.configs[test],
                })
            ).ok;
        configModel.setValue('{"enabled":');
        await saveAndCheck();
        const configDraft =
            state.configDrafts[test] === '{"enabled":' &&
            JSON.parse(state.configs[test]).enabled === false &&
            problems.some((p) => p.id === configId);
        configModel.setValue('{"enabled":false}');
        await saveAndCheck();
        const config = context && configOpened && configSaved && configDraft;
        $('#settings-open').click();
        const settingsOpened = !$('#settings-view').hidden;
        $('#settings-open').click();
        const settings = settingsOpened && route === 'editor' && script().id === configId;
        openScript(test);
        const configTabRemains =
            state.tabs.includes(configId) && $('#tabs [data-file="' + configId + '"]');
        $('#home-tab').click();
        const homeAnimation = $('#home-view').getAnimations()[0];
        const home =
            !$('#home-view').hidden && $('#recent-list').textContent.includes('test-draft.lua');
        const executeContext = luaExecute && jsonExecuteHidden && $('#execute-script').hidden;
        const originalSidebarWidth = $('#explorer').getBoundingClientRect().width;
        sidebarGrip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        const sidebarKeyboard =
            $('#explorer').getBoundingClientRect().width === originalSidebarWidth + 20 &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.sidebarWidth ===
                originalSidebarWidth + 20;
        sidebarGrip.dispatchEvent(new MouseEvent('dblclick'));
        toggleExplorer();
        await new Promise((resolve) => setTimeout(resolve, 90));
        const middleSidebarWidth = $('#explorer').getBoundingClientRect().width;
        const sidebarMotion =
            reduceMotion() ||
            (middleSidebarWidth > 26 && middleSidebarWidth < originalSidebarWidth);
        await new Promise((resolve) => setTimeout(resolve, 200));
        const hidden =
            $('#explorer').classList.contains('collapsed') &&
            $('#explorer').getBoundingClientRect().width <= 26.5 &&
            $('#sidebar-toggle').getAttribute('aria-expanded') === 'false';
        toggleExplorer();
        await new Promise((resolve) => setTimeout(resolve, 280));
        const explorer =
            hidden &&
            !$('#explorer').classList.contains('collapsed') &&
            $('#sidebar-toggle').closest('#explorer') !== null &&
            $('#sidebar-toggle').getAttribute('aria-expanded') === 'true' &&
            !layoutMotions.size &&
            sidebarMotion &&
            sidebarKeyboard;
        const verifySection = async (name, button) => {
            const body = $('#' + name + '-body'),
                original = body.getBoundingClientRect().height;
            $(button).click();
            await new Promise((resolve) => setTimeout(resolve, 80));
            const mid = body.getBoundingClientRect().height;
            await new Promise((resolve) => setTimeout(resolve, 160));
            const closed = body.hidden;
            $(button).click();
            await new Promise((resolve) => setTimeout(resolve, 240));
            return (
                closed &&
                !body.hidden &&
                body.getBoundingClientRect().height > 0 &&
                (reduceMotion() || (mid > 0 && mid < original))
            );
        };
        const sections =
            (await verifySection('scripts', '#root-toggle')) &&
            (await verifySection('autoruns', '#autorun-toggle'));
        openScript(test);
        layoutEditor();
        const editorAnimation = $('#editor-view').getAnimations()[0];
        const routeSwitch =
            reduceMotion() ||
            Boolean(
                homeAnimation &&
                    editorAnimation &&
                    homeAnimation.effect.getKeyframes()[0].transform === 'translateX(-8px)' &&
                    editorAnimation.effect.getKeyframes()[0].transform === 'translateX(8px)' &&
                    editorAnimation.effect.getTiming().duration === 180,
            );
        await new Promise((resolve) => setTimeout(resolve, 210));
        const minimapRect = () => $('#code-editor .minimap').getBoundingClientRect();
        const stableRight = minimapRect().right,
            stableWidth = minimapRect().width;
        const sampleMinimap = () =>
            Math.abs(minimapRect().right - stableRight) < 1.5 &&
            Math.abs(minimapRect().width - stableWidth) < 1.5;
        toggleExplorer();
        await new Promise((resolve) => setTimeout(resolve, 80));
        const collapseStable = sampleMinimap();
        const collapseAligned =
            Math.abs(
                $('#code-editor').getBoundingClientRect().left -
                    $('#editor-view').getBoundingClientRect().left,
            ) < 1.5 && Math.abs(editor.getLayoutInfo().width - $('#code-editor').clientWidth) < 1.5;
        await new Promise((resolve) => setTimeout(resolve, 180));
        const collapsedStable = sampleMinimap();
        toggleExplorer();
        await new Promise((resolve) => setTimeout(resolve, 80));
        const expandStable = sampleMinimap();
        const expandAligned =
            Math.abs(
                $('#code-editor').getBoundingClientRect().left -
                    $('#editor-view').getBoundingClientRect().left,
            ) < 1.5 && Math.abs(editor.getLayoutInfo().width - $('#code-editor').clientWidth) < 1.5;
        await new Promise((resolve) => setTimeout(resolve, 180));
        const expandedStable = sampleMinimap();
        const sidebarMinimapStable =
            collapseStable && collapsedStable && expandStable && expandedStable;
        const sidebarTextSync = collapseAligned && expandAligned;
        const oldHeight = dockHeight();
        dockGrip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
        const resized = dockHeight() > oldHeight;
        const panelButton = (id) => $('#panel-tabs [data-panel="' + id + '"]');
        simulateOrderDrag(panelButton('problems'), panelButton('console'));
        const swappedPanels =
            state.prefs.panelOrder.join(',') === 'problems,console' &&
            panel === 'console' &&
            $('#panel-tabs').firstElementChild.dataset.panel === 'problems' &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.panelOrder[0] ===
                'problems';
        panelButton('problems').click();
        const reversedPanelMotion =
            reduceMotion() ||
            $('#panel-body').getAnimations()[0]?.effect.getKeyframes()[0].transform ===
                'translateX(-10px)';
        panelButton('console').click();
        simulateOrderDrag(panelButton('console'), panelButton('problems'));
        const panelReorder =
            swappedPanels &&
            reversedPanelMotion &&
            state.prefs.panelOrder.join(',') === 'console,problems';
        $('[data-panel="problems"]').click();
        const switchForward = $('#panel-body').getAnimations()[0];
        const switchKeyframes = switchForward?.effect.getKeyframes();
        $('[data-panel="console"]').click();
        const switchBack = $('#panel-body').getAnimations()[0];
        const panelSwitch =
            reduceMotion() ||
            Boolean(
                switchForward &&
                    switchBack &&
                    switchForward.playState === 'idle' &&
                    switchBack.effect.getTiming().duration === 180 &&
                    switchKeyframes[0].transform === 'translateX(10px)' &&
                    switchKeyframes[0].filter === 'blur(1.25px)' &&
                    switchBack.effect.getKeyframes()[0].transform === 'translateX(-10px)',
            );
        await new Promise((resolve) => setTimeout(resolve, 210));
        const panelElement = $('#output-panel'),
            expandedHeight = panelElement.getBoundingClientRect().height,
            editorHeight = editor.getLayoutInfo().height,
            minimapWidth = editor.getLayoutInfo().minimap.minimapWidth;
        $('#collapse-panel').click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        const frozenMinimap =
            reduceMotion() ||
            (!editor.getOption(monaco.editor.EditorOption.automaticLayout) &&
                editor.getLayoutInfo().height === editorHeight &&
                editor.getLayoutInfo().minimap.minimapWidth === minimapWidth);
        const middleHeight = panelElement.getBoundingClientRect().height,
            arrowMoving =
                matchMedia('(prefers-reduced-motion: reduce)').matches ||
                (panelAngle > 0 && panelAngle < 180);
        await new Promise((resolve) => setTimeout(resolve, 220));
        const dockCollapsed = $('#panel-body').hidden;
        const foldedHeight = dockHeight();
        dockGrip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
        const lockedGrip =
            dockGrip.getAttribute('aria-disabled') === 'true' &&
            dockGrip.tabIndex === -1 &&
            collapsed &&
            dockHeight() === foldedHeight;
        $('[data-panel="problems"]').click();
        const foldedProblems =
            collapsed &&
            $('#panel-body').hidden &&
            panel === 'problems' &&
            $('#panel-body').getAnimations().length === 0;
        $('[data-panel="console"]').click();
        const foldedTabs =
            foldedProblems && collapsed && $('#panel-body').hidden && panel === 'console';
        const animated =
            matchMedia('(prefers-reduced-motion: reduce)').matches ||
            (middleHeight < expandedHeight - 2 && middleHeight > 35);
        const physicallyCollapsed = Math.abs(panelElement.getBoundingClientRect().height - 32) < 2;
        $('#collapse-panel').click();
        await new Promise((resolve) => setTimeout(resolve, 300));
        const dock =
            resized &&
            dockCollapsed &&
            physicallyCollapsed &&
            !$('#panel-body').hidden &&
            animated &&
            arrowMoving &&
            lockedGrip &&
            foldedTabs &&
            frozenMinimap &&
            editor.getOption(monaco.editor.EditorOption.automaticLayout) &&
            editor.getOption(monaco.editor.EditorOption.minimap).enabled &&
            editor.getLayoutInfo().minimap.minimapWidth > 0;
        if (!dock)
            console.warn(
                'Dock test details',
                JSON.stringify({
                    resized,
                    dockCollapsed,
                    physicallyCollapsed,
                    visible: !$('#panel-body').hidden,
                    animated,
                    arrowMoving,
                    lockedGrip,
                    foldedTabs,
                    frozenMinimap,
                    autoLayout: editor.getOption(monaco.editor.EditorOption.automaticLayout),
                    minimap: editor.getLayoutInfo().minimap.minimapWidth,
                }),
            );
        const caretSize = $('#collapse-panel .ui-icon').getBoundingClientRect().width <= 9.5;
        const iconFont = ['#settings-open .ui-icon', '#home-tab .ui-icon'].every(
            (sel) =>
                getComputedStyle($(sel)).fontFamily.includes('codicon') &&
                $(sel).getBoundingClientRect().height > 10,
        );
        for (const id of pending.keys()) cancelPending(id);
        models.delete(test);
        models.delete(jsonId);
        models.delete(configId);
        state = JSON.parse(initial);
        selectedFolder = null;
        collapsed = false;
        panel = 'console';
        problems = [];
        checks.clear();
        logs = initialLogs;
        openScript(first);
        renderPanel();
        persist();
        const windowChrome = Boolean(
            $('#window-minimize .ui-icon') &&
                $('#window-maximize .ui-icon') &&
                $('#window-close .ui-icon') &&
                typeof (await window.catfoodDesktop.windowState())?.maximized === 'boolean' &&
                ['#window-minimize', '#window-maximize', '#window-close'].every(
                    (sel) => !$(sel).hasAttribute('title'),
                ),
        );
        const brandBounds = $('.brand svg').getBoundingClientRect(),
            titleBounds = $('.titlebar').getBoundingClientRect();
        const brandAligned =
            Math.abs(
                (brandBounds.top + brandBounds.bottom - titleBounds.top - titleBounds.bottom) / 2,
            ) < 1 &&
            brandBounds.top >= titleBounds.top &&
            brandBounds.bottom <= titleBounds.bottom;
        const attachmentStatus = $('#attachment-status').textContent === 'Not attached';
        const centerAligned = ['.window-title', '#save-status'].every((selector) => {
            const b = $(selector).getBoundingClientRect();
            return Math.abs((b.left + b.right) / 2 - innerWidth / 2) < 1;
        });
        const compactTabs =
            $('.tab-bar').getBoundingClientRect().height === 30 &&
            $('.tree-heading').getBoundingClientRect().height === 30;
        const noFileTooltips = !document.querySelector('.sidebar [title],.tab-bar [title]');
        $('#tabs .tab-open').dispatchEvent(
            new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: 300,
                clientY: 48,
            }),
        );
        const tabMenuStyled = Boolean(
            $('[data-context="close"]') &&
                $('[data-context="closeOthers"]') &&
                $('[data-context="closeAll"]') &&
                $('#tree-menu .menu-separator'),
        );
        const pinAction = $('[data-context="pinTab"]');
        pinAction?.click();
        const pinnedFirst =
            isPinned(first) &&
            Boolean($('#tabs [data-order-tab="' + first + '"] .tab-pin')) &&
            !$('#tabs [data-order-tab="' + first + '"] .tab-close') &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).pinnedTabs.includes(first);
        const other = state.scripts.find((item) => item.id !== first && !isJson(item));
        openScript(other.id);
        const pinsOrdered =
            state.tabs[0] === first && $('.tab-bar').firstElementChild.id === 'home-tab';
        simulateOrderDrag(tabFor(other.id), tabFor(first));
        const pinsProtected = state.tabs[0] === first;
        closeUnpinnedTabs();
        const pinsRemain = state.tabs.length === 1 && state.tabs[0] === first;
        tabFor(first).dispatchEvent(
            new MouseEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX: 300,
                clientY: 48,
            }),
        );
        const unpinAction = $('[data-context="pinTab"]');
        const unpinLabel = unpinAction?.textContent.includes('Unpin');
        unpinAction?.click();
        const pinTabs = Boolean(
            pinnedFirst &&
                pinsOrdered &&
                pinsProtected &&
                pinsRemain &&
                unpinLabel &&
                !isPinned(first) &&
                $('#tabs [data-order-tab="' + first + '"] .tab-close'),
        );
        closeMenu();
        const contextMenuStyle = fileMenuStyled && tabMenuStyled;
        const minimapDivider =
            getComputedStyle($('#code-editor .minimap'), '::before').backgroundColor ===
            'rgb(45, 45, 45)';
        const docsLink =
            $('#open-docs').tagName === 'BUTTON' && (await window.catfoodDesktop.openDocs()).ok;
        let debuggerUi = true;
        if (new URLSearchParams(location.search).get('localDebug') === '1') {
            const debugTestId = newScript();
            editor.getModel().setValue('local x=2\nlocal y=x+3\nprint(y)');
            editor.setPosition({ lineNumber: 2, column: 1 });
            selectPanel('problems');
            $('[data-local-debug="breakpoint"]').click();
            const waitDebug = async (predicate) => {
                for (let i = 0; i < 60; i++) {
                    if (predicate()) return true;
                    await new Promise((resolve) => setTimeout(resolve, 50));
                }
                return false;
            };
            $('[data-local-debug="start"]').click();
            const debugStarted = await waitDebug(
                () => localDebug.status === 'paused' && localDebug.line === 1,
            );
            if (debugStarted) $('[data-local-debug="continue"]').click();
            const debugBreakpoint =
                debugStarted &&
                (await waitDebug(() => localDebug.status === 'paused' && localDebug.line === 2));
            const debugLocals =
                debugBreakpoint && $('.local-debug-locals')?.textContent.includes('x = 2');
            if (debugBreakpoint) $('[data-local-debug="continue"]').click();
            const debugFinished =
                debugBreakpoint && (await waitDebug(() => localDebug.status === 'finished'));
            debuggerUi = Boolean(
                debugStarted &&
                    debugBreakpoint &&
                    debugLocals &&
                    debugFinished &&
                    logs.some((log) => log.message === 'Local debug: 5'),
            );
            if (debugFinished) {
                $('[data-local-debug="load-snapshot"]').click();
                const loaded = await waitDebug(
                    () => localDebugSnapshot?.player.name === 'ExamplePlayer' && !snapshotLoading,
                );
                const label =
                    loaded && $('.local-debug-snapshot')?.textContent.includes('ExamplePlayer');
                editor.getModel().setValue('local p=snapshot.player()\nprint(p.name,p.health)');
                if (loaded) $('[data-local-debug="start"]').click();
                const snapshotStarted =
                    loaded && (await waitDebug(() => localDebug.status === 'paused'));
                if (snapshotStarted) $('[data-local-debug="continue"]').click();
                const snapshotFinished =
                    snapshotStarted && (await waitDebug(() => localDebug.status === 'finished'));
                if (snapshotFinished) $('[data-local-debug="clear-snapshot"]').click();
                debuggerUi = Boolean(
                    debuggerUi &&
                        label &&
                        snapshotFinished &&
                        localDebugSnapshot === null &&
                        logs.some((log) => log.message === 'Local debug: ExamplePlayer\t18'),
                );
            }
            if (debugging()) await localDebugAction('stop');
            openScript(first);
            closeTab(debugTestId);
            cancelPending(debugTestId);
            models.delete(debugTestId);
            state.scripts = state.scripts.filter((item) => item.id !== debugTestId);
            state.recent = state.recent.filter((id) => id !== debugTestId);
            state.closedTabs = state.closedTabs.filter((id) => id !== debugTestId);
            persist();
            selectPanel('console');
        }
        const originalMemory = state.prefs.scriptMemoryMb;
        $('#script-memory-guard').value = '16';
        $('#script-memory-guard').dispatchEvent(new Event('change'));
        const memorySetting =
            state.prefs.scriptMemoryMb === 16 &&
            JSON.parse(localStorage.getItem('catfood-workspace-v1')).prefs.scriptMemoryMb === 16 &&
            $('[data-select-for="script-memory-guard"] .select-label').textContent === '16 MiB';
        $('#script-memory-guard').value = String(originalMemory);
        $('#script-memory-guard').dispatchEvent(new Event('change'));
        const profileItem = script(),
            profileVersion = editor.getModel().getVersionId();
        const sampleProfile = {
            memoryBytes: 1572864,
            peakMemoryBytes: 2621440,
            memoryLimitBytes: 8388608,
            calls: 24,
            allocationDenials: 0,
            totalMs: 9.8,
            maxMs: 1.7,
            tasks: 1,
            listeners: 1,
            callbacks: [
                {
                    kind: 'every',
                    source: 'Catfood',
                    line: 1,
                    calls: 24,
                    errors: 0,
                    totalMs: 9.8,
                    maxMs: 1.7,
                },
            ],
        };
        stopPanelAnimation();
        panel = 'problems';
        collapsed = false;
        rememberScriptProfile(
            {
                documentId: profileItem.id,
                name: profileItem.name,
                version: profileVersion,
                id: 991,
                state: 'running',
                running: true,
                profile: sampleProfile,
            },
            true,
        );
        renderPanel();
        renderScriptProfiling(true);
        const profileLive =
            $('#script-profiling').textContent.includes('1.50 MiB') &&
            $('#script-profiling').textContent.includes('2.50 MiB') &&
            $('#script-profiling').textContent.includes('1.70 ms');
        $('[data-profile-line]').click();
        const profileNavigation = editor.getPosition().lineNumber === 1;
        scriptProfiles.get(profileItem.id).version = profileVersion - 1;
        renderScriptProfiling(true);
        const staleProfile = !$('[data-profile-line]');
        rememberScriptProfile({
            documentId: profileItem.id,
            id: 991,
            state: 'stopped',
            running: false,
        });
        renderScriptProfiling(true);
        const profileStopped =
            $('#script-profiling').textContent.includes('stopped') &&
            $('#script-profiling').textContent.includes('0.0 KiB');
        const scriptProfiling = Boolean(
            profileLive && profileNavigation && staleProfile && profileStopped,
        );
        scriptProfiles.delete(profileItem.id);
        renderScriptProfiling(true);
        window.__catfoodProfilePreview = () => {
            setRoute('editor');
            panel = 'problems';
            collapsed = false;
            stopPanelAnimation();
            resizeDock(360);
            rememberScriptProfile(
                {
                    documentId: script().id,
                    name: script().name,
                    version: editor.getModel().getVersionId(),
                    id: 992,
                    state: 'running',
                    running: true,
                    profile: sampleProfile,
                },
                true,
            );
            renderPanel();
            renderScriptProfiling(true);
            $('#script-profiling').scrollIntoView({ block: 'start' });
        };
        const result = {
            scriptProfiling,
            memorySetting,
            debuggerUi,
            scriptLifecycle,
            colorPicker,
            multiSelection,
            editorViewPersistence,
            findAllReferences,
            luaFormatted,
            symbolOutline,
            symbolRename,
            commandPalette,
            localHistory,
            luaIntellisense,
            fileManagement,
            mcpSettings,
            themedDropdown,
            settingsPreferences,
            manualWhenOff,
            keyboardShortcuts,
            nativeSaveAs,
            panelReorder,
            configTabRemains: Boolean(configTabRemains),
            pinTabs,
            renameFocus,
            inlineRename,
            contextMenuStyle,
            untitledReuse,
            resizeMinimap,
            executeContext,
            themeToggle,
            sidebarTextSync,
            docsLink,
            dragMove,
            sidebarMinimapStable,
            instantLua,
            minimapDivider,
            dragOrdering,
            folderOrdering,
            autorunOrdering,
            noFileTooltips,
            chromeSwitch,
            routeSwitch,
            scriptSwitch,
            json,
            compactTabs,
            centerAligned,
            panelSwitch,
            attachmentStatus,
            goToLine,
            spacing,
            brandAligned,
            windowChrome,
            passed,
            failed,
            saved,
            autosave,
            manual,
            autorun,
            config,
            settings,
            folderCreated,
            nested,
            newline,
            indentation,
            foldCaret,
            foldContent,
            renamed,
            temporary,
            revealed,
            home,
            explorer,
            sections,
            dock,
            caretSize,
            iconFont,
        };
        return { ok: Object.values(result).every(Boolean), ...result };
    };
