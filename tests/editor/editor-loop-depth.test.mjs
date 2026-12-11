import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDeepLoops } from '../../scripts/check-editor-loops.mjs';

test('two nested loops and sequential iterator calls are allowed', () => {
    assert.deepEqual(findDeepLoops('for (const a of xs) { for (const b of a) {} }'), []);
    assert.deepEqual(findDeepLoops('xs.filter(x => x).map(x => x)'), []);
});

test('three explicit nested loops are rejected', () => {
    const code = 'for (const a of xs) { while (true) { for (const b of a) {} } }';
    assert.deepEqual(findDeepLoops(code), [{ line: 1, depth: 3 }]);
});

test('inline iterator callbacks contribute to nesting depth', () => {
    const code = 'xs.some(a => a.filter(b => b.some(c => c)))';
    assert.deepEqual(findDeepLoops(code), [{ line: 1, depth: 3 }]);
    assert.deepEqual(findDeepLoops('for (const a of xs) { a.map(b => b); }'), []);
});
