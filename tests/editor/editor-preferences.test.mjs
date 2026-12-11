import assert from 'node:assert/strict';
import {
    editorDefaults,
    normalizeEditorPrefs,
    normalizeWorkspacePreferences,
    normalizeTheme,
    normalizeThemeEntry,
    normalizePlugin,
    themeDefaults,
} from '../../src/editor-preferences.mjs';
import { normalizeHex, parsePickerHex, hexToHsv, hsvToHex } from '../../src/color-picker.mjs';

const prefs = {
    lineNumbers: 'relative',
    indentStyle: 'tabs',
    cursorStyle: 'unknown',
    formatOnSave: 'yes',
};
normalizeEditorPrefs(prefs);
assert.equal(prefs.lineNumbers, 'relative');
assert.equal(prefs.indentStyle, 'tabs');
assert.equal(prefs.cursorStyle, editorDefaults.cursorStyle);
assert.equal(prefs.formatOnSave, false);
assert.equal(
    normalizeTheme({ background: '#123abc', foreground: 'url(test)' }).background,
    '#123abc',
);
assert.equal(normalizeTheme({ foreground: 'url(test)' }).foreground, themeDefaults.foreground);
assert.deepEqual(
    normalizePlugin({
        name: 'Notes',
        snippets: [{ label: 'note', body: '-- Note: ' }],
        run: 'ignored',
    }),
    {
        name: 'Notes',
        snippets: [{ label: 'note', body: '-- Note: ', description: '' }],
        enabled: true,
    },
);
assert.throws(() => normalizePlugin({ name: 'Invalid', snippets: [{ label: 'note', body: 4 }] }));
assert.equal(
    normalizeThemeEntry({ name: 'Test', colors: { background: '#123456' } }).colors.background,
    '#123456',
);
assert.throws(() => normalizeThemeEntry({ name: 'Invalid' }));
assert.equal(normalizeHex('#f80'), '#ff8800');
assert.equal(normalizeHex('invalid'), null);
assert.deepEqual(parsePickerHex('#abc8', true), {
    hex: '#aabbcc',
    alpha: 136 / 255,
    explicitAlpha: true,
});
assert.equal(parsePickerHex('#aabbcc88', false), null);
for (const hex of ['#ffffff', '#000000', '#ff0000', '#00ff00', '#0000ff', '#8eaebf', '#abcd12']) {
    const { h, s, v } = hexToHsv(hex);
    assert.equal(hsvToHex(h, s, v), hex);
}
assert.equal(hsvToHex(-60, 1, 1), '#ff00ff');
assert.equal(hsvToHex(-30, 1, 1), hsvToHex(330, 1, 1));
assert.equal(hsvToHex(390, 1, 1), hsvToHex(30, 1, 1));
const restored = {
    fontFamily: 'unknown',
    fontSize: 100,
    lineHeight: 1,
    accent: 'chroma',
    customAccent: '#abc',
    uiScale: 123,
    panelOrder: ['console', 'console'],
    tabSize: 12,
    customThemeEnabled: true,
    customColors: { background: '#123456' },
    mcpShareSource: false,
    mcpAllowProposals: true,
    editorPlugins: [{ name: 'Invalid' }],
};
normalizeWorkspacePreferences(restored, ['appearance', 'editor'], () => 'migrated');
assert.equal(restored.fontFamily, 'Cascadia Mono');
assert.equal(restored.fontSize, 24);
assert.equal(restored.lineHeight, 18);
assert.equal(restored.accent, 'custom');
assert.equal(restored.customAccent, '#aabbcc');
assert.equal(restored.uiScale, 100);
assert.deepEqual(restored.panelOrder, ['console', 'problems']);
assert.equal(restored.tabSize, 4);
assert.equal(restored.activeThemeId, 'migrated');
assert.equal(restored.customThemes[0].colors.background, '#123456');
assert.equal(restored.customThemeEnabled, undefined);
assert.equal(restored.mcpAllowProposals, false);
assert.deepEqual(restored.editorPlugins, []);
console.log('Editor preferences passed');
