import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    defaultKeybinds,
    normalizeKeybinds,
    shortcutFromEvent,
} from '../../src/editor-shortcuts.mjs';

test('new workspaces use the default bindings', () => {
    assert.deepEqual(normalizeKeybinds(undefined), defaultKeybinds);
    assert.deepEqual(normalizeKeybinds(null), defaultKeybinds);
});

test('saved bindings take precedence over defaults for new actions', () => {
    const saved = { newLua: 'Ctrl+S', closeTab: '', newJson: 'Ctrl+S', unknown: 'Ctrl+X' };
    const normalized = normalizeKeybinds(saved);
    assert.equal(normalized.newLua, 'Ctrl+S');
    assert.equal(normalized.newJson, 'Ctrl+S');
    assert.equal(normalized.save, '');
    assert.equal(normalized.closeTab, '');
    assert.equal(normalized.nextTab, defaultKeybinds.nextTab);
    assert.equal('unknown' in normalized, false);
    assert.equal(saved.save, undefined);
});

test('invalid saved values revert to defaults', () => {
    const normalized = normalizeKeybinds({ newLua: false, save: 'x'.repeat(46) });
    assert.equal(normalized.newLua, defaultKeybinds.newLua);
    assert.equal(normalized.save, defaultKeybinds.save);
});

test('keyboard events produce canonical shortcut strings', () => {
    assert.equal(shortcutFromEvent({ key: 's', ctrlKey: true }), 'Ctrl+S');
    assert.equal(shortcutFromEvent({ key: '+', ctrlKey: true }), 'Ctrl+Plus');
    assert.equal(shortcutFromEvent({ key: ' ', ctrlKey: true }), 'Ctrl+Space');
    assert.equal(shortcutFromEvent({ key: 'F12', shiftKey: true }), 'Shift+F12');
    assert.equal(shortcutFromEvent({ key: 'h', ctrlKey: true, altKey: true }), 'Ctrl+Alt+H');
});

test('reserved or incomplete shortcuts are ignored', () => {
    for (const event of [
        { key: 'a' },
        { key: 'a', metaKey: true },
        { key: 'Control', ctrlKey: true },
        { key: 'Escape', ctrlKey: true },
        { key: 'F4', altKey: true },
        { key: 'Delete', ctrlKey: true, altKey: true },
    ]) {
        assert.equal(shortcutFromEvent(event), null);
    }
});
