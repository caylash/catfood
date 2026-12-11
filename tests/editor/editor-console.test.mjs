import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    appendConsoleLog,
    filterConsoleLogs,
    sameConsoleEntries,
    formatConsoleText,
} from '../../src/editor-console.mjs';

const entry = (message, kind = 'info') => ({ message, kind, time: '12:34:56' });

test('console retains the most recent 150 entries', () => {
    const logs = [];
    for (let i = 0; i < 160; i++) appendConsoleLog(logs, entry(String(i)));
    assert.equal(logs.length, 150);
    assert.equal(logs[0].message, '10');
    assert.equal(logs.at(-1).message, '159');
});

test('console discards older entries when the character budget is exceeded', () => {
    const logs = [entry('a'.repeat(140000)), entry('b'.repeat(100000))];
    appendConsoleLog(logs, entry('c'.repeat(40000)));
    assert.deepEqual(
        logs.map((log) => log.message[0]),
        ['b', 'c'],
    );
    const oversized = entry('d'.repeat(270000));
    appendConsoleLog(logs, oversized);
    assert.deepEqual(logs, [oversized]);
});

test('filters retain original source indices and clipboard formatting', () => {
    const logs = [
        entry('info'),
        entry('error', 'error'),
        entry('warn', 'warning'),
        entry('ok', 'success'),
    ];
    const visible = filterConsoleLogs(logs, 'info');
    assert.deepEqual(
        visible.map((item) => item.index),
        [0, 2],
    );
    assert.equal(formatConsoleText(visible), '12:34:56  info\n12:34:56  warn');
    assert.equal(sameConsoleEntries(visible, filterConsoleLogs(logs, 'info')), true);
    assert.equal(sameConsoleEntries(visible, filterConsoleLogs(logs, 'error')), false);
});
