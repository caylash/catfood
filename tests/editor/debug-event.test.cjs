const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parseDebugEvent } = require('../../local-debugger.cjs');

test('debugger events retain only recognized protocol fields', () => {
    const paused = {
        type: 'paused',
        line: 3,
        locals: [{ name: 'x', value: '1', extra: true }],
        extra: true,
    };
    assert.deepEqual(parseDebugEvent(JSON.stringify(paused)), {
        type: 'paused',
        line: 3,
        locals: [{ name: 'x', value: '1' }],
    });
    assert.deepEqual(
        parseDebugEvent(JSON.stringify({ type: 'output', message: 'Hello', extra: true })),
        { type: 'output', message: 'Hello' },
    );
    assert.deepEqual(parseDebugEvent('{"type":"finished","extra":true}'), { type: 'finished' });
});

test('malformed or oversized debugger messages are rejected', () => {
    for (const line of [
        '{',
        'null',
        '[]',
        '{"type":"unknown"}',
        '{"type":"output","message":1}',
        ' '.repeat(256 * 1024 + 1),
    ]) {
        assert.throws(() => parseDebugEvent(line), /Invalid debugger response/);
    }
});

test('pause events validate source positions and local values', () => {
    for (const event of [
        { type: 'paused', line: 0, locals: [] },
        { type: 'paused', line: 262146, locals: [] },
        { type: 'paused', line: 1, locals: [{ name: 'x', value: 1 }] },
        { type: 'paused', line: 1, locals: Array(65).fill({ name: 'x', value: '1' }) },
    ]) {
        assert.throws(() => parseDebugEvent(JSON.stringify(event)), /Invalid pause event/);
    }
});
