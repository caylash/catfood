import assert from 'node:assert/strict';
import { test } from 'node:test';
import { searchFileNames, searchSavedFiles } from '../../src/workspace-search.mjs';

const saved = {
    name: 'Notes.lua',
    content: 'local a = 1\r\n  local Message = "hello"\r\n-- message',
};
const draft = { name: 'Draft.lua', content: 'local message = 1', temporary: true };

test('filename search is case-insensitive and includes drafts', () => {
    assert.deepEqual(searchFileNames([saved, draft], 'NOTES'), [saved]);
    assert.deepEqual(searchFileNames([saved, draft], 'lua'), [saved, draft]);
});

test('content search skips temporary files and returns one-based positions', () => {
    const matches = searchSavedFiles([saved, draft], 'MESSAGE');
    assert.deepEqual(
        matches.map(({ item, line, column }) => ({ item, line, column })),
        [
            { item: saved, line: 2, column: 9 },
            { item: saved, line: 3, column: 4 },
        ],
    );
    assert.deepEqual(searchSavedFiles([saved], '  '), []);
});

test('content search bounds snippet length and result count', () => {
    const long = { name: 'long.lua', content: 'x'.repeat(150) + 'needle' + 'y'.repeat(200) };
    const [match] = searchSavedFiles([long], 'needle');
    assert.equal(match.column, 151);
    assert(match.snippet.startsWith('...'));
    assert.equal(match.snippet.length, 138);
    assert.equal(
        searchSavedFiles(
            [{ name: 'many.lua', content: Array(120).fill('match').join('\n') }],
            'match',
        ).length,
        100,
    );
});
