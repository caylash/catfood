import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildManifest } from '../../scripts/editor-build-integrity.mjs';

test('build checksums are ordered and detect content changes', (context) => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'catfood-integrity-test-'));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(path.join(root, 'assets'));
    writeFileSync(path.join(root, 'index.html'), 'one');
    writeFileSync(path.join(root, 'assets', 'app.js'), 'two');
    const initial = buildManifest(root);
    assert.equal(initial, buildManifest(root));
    assert.deepEqual(
        initial
            .trim()
            .split('\n')
            .map((line) => line.split('  ')[1]),
        ['assets/app.js', 'index.html'],
    );
    writeFileSync(path.join(root, 'index.html'), 'changed');
    assert.notEqual(buildManifest(root), initial);
});
