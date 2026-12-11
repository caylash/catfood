import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    createExplorerIndex,
    createFolderIndex,
    ensureFolderPath,
    canMoveFolder,
    reorderIds,
} from '../../src/workspace-tree.mjs';

const folders = [
    { id: 'z', name: 'Zulu' },
    { id: 'a', name: 'Alpha' },
    { id: 'nested', name: 'Nested', parentId: 'a' },
];
const files = [
    { id: 'b', name: 'b.lua' },
    { id: 'c', name: 'a.lua' },
    { id: 'inner', name: 'inner.lua', folderId: 'nested' },
    { id: 'draft', name: 'draft.lua', temporary: true },
    { id: 'config', name: 'config.json', configFor: 'b' },
];
const ids = (entries) => entries.map(({ item }) => item.id);

test('folder ancestors stop at missing or cyclic parents', () => {
    const index = createFolderIndex(folders);
    assert.deepEqual(
        index.ancestors('nested').map((folder) => folder.id),
        ['nested', 'a'],
    );
    assert.deepEqual(index.ancestors('missing'), []);
    const cyclic = createFolderIndex([
        { id: 'a', name: 'A', parentId: 'b' },
        { id: 'b', name: 'B', parentId: 'a' },
    ]);
    assert.deepEqual(
        cyclic.ancestors('a').map((folder) => folder.id),
        ['a', 'b'],
    );
});

test('groups files and folders by parent with the existing default ordering', () => {
    const tree = createExplorerIndex(folders, files, {});
    assert.deepEqual(ids(tree.children(null)), ['a', 'z', 'c', 'b']);
    assert.deepEqual(ids(tree.children('a')), ['nested']);
    assert.deepEqual(ids(tree.children('nested')), ['inner']);
    assert.deepEqual(tree.children('missing'), []);
    assert.equal(tree.path('nested'), 'Alpha/Nested');
    assert.equal(tree.path('missing'), '');
});

test('custom ordering precedes the default alphabetical ordering', () => {
    const tree = createExplorerIndex(folders, files, { $root: ['b', 'z'] });
    assert.deepEqual(ids(tree.children(null)), ['b', 'z', 'a', 'c']);
});

test('a new index reflects moved files', () => {
    const moved = files.map((file) => (file.id === 'b' ? { ...file, folderId: 'a' } : file));
    const tree = createExplorerIndex(folders, moved, {});
    assert.deepEqual(ids(tree.children('a')), ['nested', 'b']);
    assert.deepEqual(ids(tree.children(null)), ['a', 'z', 'c']);
});

test('folder paths reuse case-insensitive names and create missing ancestors', () => {
    const tree = folders.map((folder) => ({ ...folder }));
    let next = 0;
    assert.equal(
        ensureFolderPath(tree, ['alpha', 'nested', 'New'], () => `new-${++next}`),
        'new-1',
    );
    assert.equal(tree.length, 4);
    assert.deepEqual(tree.at(-1), { id: 'new-1', name: 'New', parentId: 'nested', expanded: true });
    assert.equal(
        ensureFolderPath(tree, ['ALPHA', 'NESTED', 'new'], () => assert.fail('Unexpected folder')),
        'new-1',
    );
    assert.equal(ensureFolderPath(tree, []), null);
});

test('folder moves reject self, descendants, duplicate names and excessive depth', () => {
    assert.equal(canMoveFolder(folders, files, 'a', 'z'), true);
    assert.equal(canMoveFolder(folders, files, 'a', 'nested'), false);
    assert.equal(canMoveFolder(folders, files, 'a', null), false);
    assert.equal(
        canMoveFolder(folders, [...files, { name: 'Alpha', folderId: 'z' }], 'a', 'z'),
        false,
    );
    const deep = Array.from({ length: 15 }, (_, i) => ({
        id: `level-${i}`,
        name: `Level ${i}`,
        parentId: i > 0 ? `level-${i - 1}` : null,
    }));
    assert.equal(canMoveFolder([...folders, ...deep], files, 'a', 'level-14'), false);
    assert.equal(canMoveFolder([...folders, ...deep], files, 'z', 'level-14'), true);
});

test('ordering moves entries without changing the input array', () => {
    const order = ['a', 'b', 'c'];
    assert.deepEqual(reorderIds(order, 'a', 'c', true), ['b', 'c', 'a']);
    assert.deepEqual(reorderIds(order, 'c', 'a', false), ['c', 'a', 'b']);
    assert.equal(reorderIds(order, 'missing', 'a', true), order);
    assert.deepEqual(order, ['a', 'b', 'c']);
});
