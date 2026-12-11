import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    normalizeTabState,
    nextUntitledName,
    hasOpenNameConflict,
    recordClosedTabs,
    takeRecentClosedTab,
    nextTabId,
    partitionTabs,
} from '../../src/editor-tabs.mjs';

const scripts = [
    { id: 'a', name: 'a.lua' },
    { id: 'b', name: 'b.lua' },
    { id: 'c', name: 'c.json' },
    { id: 'd', name: 'untitled-1.lua', temporary: true },
    { id: 'e', name: 'untitled-2.lua', temporary: true },
];

test('restored tabs preserve stable pinned order and valid close history', () => {
    const restored = normalizeTabState({
        tabs: ['a', 'c', 'b'],
        scripts,
        pinnedTabs: ['b', 'c', 'missing'],
        closedTabs: ['d', 'a', 'missing', 'd', 'e'],
    });
    assert.deepEqual(restored, {
        tabs: ['b', 'a', 'c'],
        pinnedTabs: ['b'],
        closedTabs: ['d', 'e'],
    });
    assert.deepEqual(
        partitionTabs(['a', 'b', 'c'], (id) => id !== 'b'),
        { kept: ['a', 'c'], closed: ['b'] },
    );
});

test('draft names avoid conflicts with open temporary documents only', () => {
    assert.equal(nextUntitledName(scripts, ['d'], 'lua'), 'untitled-2.lua');
    assert.equal(nextUntitledName(scripts, ['d', 'e'], 'lua'), 'untitled-3.lua');
    assert.equal(nextUntitledName(scripts, ['d'], 'json'), 'untitled-1.json');
    const duplicate = { id: 'new', name: 'UNTITLED-1.LUA', temporary: true };
    assert.equal(hasOpenNameConflict(duplicate, scripts, ['d']), true);
    assert.equal(hasOpenNameConflict(duplicate, scripts, ['e']), false);
});

test('closed tabs filter stale records and retain most recent history', () => {
    assert.deepEqual(recordClosedTabs(['a', 'b'], ['a', 'c']), ['b', 'a', 'c']);
    assert.equal(
        recordClosedTabs(
            [],
            Array.from({ length: 60 }, (_, i) => `id-${i}`),
        ).length,
        50,
    );
    assert.deepEqual(takeRecentClosedTab(['a', 'd', 'missing', 'b'], ['b'], scripts), {
        id: 'd',
        remaining: ['a'],
    });
    assert.deepEqual(takeRecentClosedTab(['missing'], [], scripts), { id: null, remaining: [] });
});

test('tab cycling includes home and ignores missing documents', () => {
    assert.equal(nextTabId(['a', 'missing', 'b'], scripts, null, 1), 'a');
    assert.equal(nextTabId(['a', 'b'], scripts, 'b', 1), null);
    assert.equal(nextTabId(['a', 'b'], scripts, null, -1), 'b');
    assert.equal(nextTabId(['missing'], scripts, null, 1), undefined);
});
