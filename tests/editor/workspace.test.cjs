const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createWorkspace, readBoundedFile, atomicWriteFile } = require('../../workspace.cjs');
const { test } = require('node:test');

test('atomic writes preserve the destination and remove temporary files on failure', (context) => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-atomic-write-'));
    context.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const destination = path.join(base, 'settings.json');
    atomicWriteFile(destination, 'original');
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
        if (to === destination) throw Error('Fixture rename failure');
        return rename(from, to);
    };
    try {
        assert.throws(() => atomicWriteFile(destination, 'replacement'), /Fixture rename failure/);
    } finally {
        fs.renameSync = rename;
    }
    assert.equal(fs.readFileSync(destination, 'utf8'), 'original');
    assert.deepEqual(fs.readdirSync(base), ['settings.json']);
    atomicWriteFile(destination, 'replacement');
    assert.equal(fs.readFileSync(destination, 'utf8'), 'replacement');
    const exclusive = path.join(base, 'exclusive.json');
    atomicWriteFile(exclusive, 'first', { replace: false });
    assert.throws(() => atomicWriteFile(exclusive, 'second', { replace: false }), {
        code: 'EEXIST',
    });
    assert.equal(fs.readFileSync(exclusive, 'utf8'), 'first');
    assert.deepEqual(fs.readdirSync(base).sort(), ['exclusive.json', 'settings.json']);
});

test('failed index commits restore file content and location', (context) => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-save-rollback-'));
    context.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const workspace = createWorkspace(base);
    const record = { id: 'original', parts: ['original.lua'], content: 'local value = 1' };
    const source = workspace.save(record);
    const manifest = path.join(base, 'script-files.json');
    const index = fs.readFileSync(manifest, 'utf8');
    const rename = fs.renameSync;

    function failIndexCommit(operation) {
        fs.renameSync = (from, to) => {
            if (to === manifest) throw Error('Fixture index failure');
            return rename(from, to);
        };
        try {
            assert.throws(operation, /Fixture index failure/);
        } finally {
            fs.renameSync = rename;
        }
    }

    failIndexCommit(() => workspace.save({ ...record, content: 'local value = 2' }));
    assert.equal(fs.readFileSync(source, 'utf8'), record.content);
    const movedParts = ['Moved', 'original.lua'];
    failIndexCommit(() =>
        workspace.save({ ...record, parts: movedParts, content: 'local value = 3' }),
    );
    assert.equal(fs.readFileSync(source, 'utf8'), record.content);
    assert.equal(fs.existsSync(path.join(base, 'scripts', ...movedParts)), false);
    failIndexCommit(() => workspace.save({ ...record, parts: movedParts }));
    assert.equal(fs.readFileSync(source, 'utf8'), record.content);
    failIndexCommit(() => workspace.save({ id: 'new', parts: ['new.lua'], content: 'return 1' }));
    assert.equal(fs.existsSync(path.join(base, 'scripts', 'new.lua')), false);
    assert.equal(fs.readFileSync(manifest, 'utf8'), index);
    assert.equal(workspace.inspect([record.id])[0].state, 'unchanged');
});

test('index size limit is enforced before writing source files', (context) => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-index-limit-'));
    context.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const workspace = createWorkspace(base);
    workspace.save({ id: 'existing', parts: ['existing.lua'], content: 'return 1' });
    const manifest = path.join(base, 'script-files.json');
    const index = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    index.existing.padding = '';
    index.existing.padding = 'x'.repeat(1024 * 1024 - Buffer.byteLength(JSON.stringify(index)) - 5);
    fs.writeFileSync(manifest, JSON.stringify(index));
    assert.throws(
        () => workspace.save({ id: 'new', parts: ['new.lua'], content: 'return 2' }),
        /index too large/,
    );
    assert.equal(fs.existsSync(path.join(base, 'scripts', 'new.lua')), false);
});

test('workspace persistence and local file operations', async (context) => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-workspace-test-'));
    context.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const bounded = path.join(base, 'bounded.json');
    fs.writeFileSync(bounded, Buffer.from('1234'));
    assert.equal(readBoundedFile(bounded, 4).toString(), '1234');
    assert.throws(() => readBoundedFile(bounded, 3), /size limit/);
    assert.throws(() => readBoundedFile(base, 256), /unavailable/);
    const workspace = createWorkspace(base);
    const separateBase = path.join(base, 'index-validation');
    const separate = createWorkspace(separateBase);
    separate.save({ id: 'valid', parts: ['one.lua'], content: '-- content' });
    const indexPath = path.join(separateBase, 'script-files.json');
    const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    fs.writeFileSync(indexPath, JSON.stringify({ valid: { ...index.valid, digest: 'invalid' } }));
    assert.throws(() => separate.inspect(['valid']), /Invalid workspace index/);
    fs.writeFileSync(
        indexPath,
        JSON.stringify({ ...index, duplicate: { ...index.valid, parts: ['ONE.lua'] } }),
    );
    assert.throws(() => separate.inspect(['valid']), /Duplicate workspace filename/);
    const record = { id: 'script-test', parts: ['Example', 'a.lua'], content: 'local x = 1' };
    const file = workspace.save(record);
    assert.equal(fs.readFileSync(file, 'utf8'), record.content);
    record.content = 'local x = 2';
    workspace.save(record);
    assert.equal(fs.readFileSync(file, 'utf8'), record.content);
    const versions = workspace.history(record.id);
    assert.equal(versions.length, 1);
    assert.equal(workspace.readVersion(record.id, versions[0].key), 'local x = 1');
    assert.equal(createWorkspace(base).readVersion(record.id, versions[0].key), 'local x = 1');
    assert.throws(() => workspace.readVersion(record.id, '../invalid'), /Invalid/);
    assert.throws(() => workspace.readVersion('unknown', versions[0].key), /Invalid/);
    workspace.save(record);
    assert.equal(workspace.history(record.id).length, 1);
    const rolling = { id: 'history-test', parts: ['history.lua'], content: '0' };
    workspace.save(rolling);
    for (let i = 1; i <= 23; i++) workspace.save({ ...rolling, content: String(i) });
    const rollingVersions = workspace.history(rolling.id);
    assert.equal(rollingVersions.length, 20);
    assert.equal(workspace.readVersion(rolling.id, rollingVersions[0].key), '22');
    assert.equal(workspace.readVersion(rolling.id, rollingVersions.at(-1).key), '3');
    assert.throws(() => workspace.save({ ...record, id: 'other' }), /already owns/);
    assert.throws(() => workspace.save({ ...record, parts: ['..', 'escape.lua'] }), /Invalid/);
    record.parts = ['Example', 'renamed.lua'];
    const renamed = workspace.save(record);
    assert.equal(fs.existsSync(file), false);
    assert.equal(fs.readFileSync(renamed, 'utf8'), record.content);
    fs.writeFileSync(renamed, 'External change');
    assert.throws(() => workspace.save({ ...record, content: 'local x = 3' }), /outside Catfood/);
    assert.equal(workspace.reveal(record), renamed);
    assert.equal(fs.readFileSync(renamed, 'utf8'), 'External change');
    const jsonRecord = {
        id: 'json-test',
        parts: ['Example', 'settings.json'],
        content: '{"enabled":true}',
    };
    const jsonFile = workspace.save(jsonRecord);
    assert.equal(fs.readFileSync(jsonFile, 'utf8'), jsonRecord.content);
    assert.equal(workspace.reveal(jsonRecord), jsonFile);
    assert.throws(() => workspace.save({ ...jsonRecord, parts: ['example.exe'] }), /Invalid/);
    fs.writeFileSync(jsonFile, '{}');
    assert.throws(
        () => workspace.save({ ...jsonRecord, content: '{"enabled":false}' }),
        /outside Catfood/,
    );
    const moveRecord = { id: 'move-test', parts: ['move.lua'], content: '-- saved source' };
    const rootSource = workspace.save(moveRecord);
    const relocated = workspace.save({ ...moveRecord, parts: ['Destination', 'move.lua'] });
    assert.equal(fs.existsSync(rootSource), false);
    assert.equal(fs.readFileSync(relocated, 'utf8'), moveRecord.content);
    const destinationCollision = workspace.save({
        id: 'move-collision',
        parts: ['Other', 'move.lua'],
        content: '-- existing',
    });
    assert.throws(
        () => workspace.save({ ...moveRecord, parts: ['Other', 'move.lua'] }),
        /already owns/,
    );
    assert.equal(fs.readFileSync(relocated, 'utf8'), moveRecord.content);
    assert.equal(fs.readFileSync(destinationCollision, 'utf8'), '-- existing');
    fs.writeFileSync(relocated, '-- external edit');
    assert.throws(() => workspace.save({ ...moveRecord, parts: ['move.lua'] }), /outside Catfood/);
    assert.equal(fs.existsSync(rootSource), false);
    assert.equal(fs.readFileSync(relocated, 'utf8'), '-- external edit');
    const configWorkspace = createWorkspace(base, {
        directory: 'configs',
        manifestName: 'config-files.json',
    });
    const folderChild = {
        id: 'folder-move-child',
        parts: ['MoveFolder', 'Nested', 'child.lua'],
        content: 'local message = "saved"',
    };
    const folderRoot = {
        id: 'folder-move-root',
        parts: ['MoveFolder', 'root.json'],
        content: '{"example":true}',
    };
    const childFile = workspace.save(folderChild),
        rootFile = workspace.save(folderRoot);
    fs.writeFileSync(childFile, '-- externally edited but preserved');
    workspace.moveFolder(['MoveFolder'], ['Destination', 'MoveFolder']);
    const movedChild = path.join(
        base,
        'scripts',
        'Destination',
        'MoveFolder',
        'Nested',
        'child.lua',
    );
    assert.equal(fs.existsSync(childFile), false);
    assert.equal(fs.existsSync(rootFile), false);
    assert.equal(fs.readFileSync(movedChild, 'utf8'), '-- externally edited but preserved');
    assert.equal(workspace.inspect([folderChild.id])[0].state, 'modified');
    assert.equal(workspace.inspect([folderRoot.id])[0].state, 'unchanged');
    assert.throws(
        () =>
            workspace.moveFolder(
                ['Destination', 'MoveFolder'],
                ['Destination', 'MoveFolder', 'Nested', 'MoveFolder'],
            ),
        /into itself/,
    );
    workspace.moveFolder(['Destination', 'MoveFolder'], ['MoveFolder']);
    assert.equal(fs.readFileSync(childFile, 'utf8'), '-- externally edited but preserved');
    assert.equal(fs.readFileSync(rootFile, 'utf8'), folderRoot.content);
    const destination = path.join(base, 'scripts', 'Destination', 'MoveFolder');
    fs.mkdirSync(destination, { recursive: true });
    assert.throws(
        () => workspace.moveFolder(['MoveFolder'], ['Destination', 'MoveFolder']),
        /already exists/,
    );
    const untracked = path.join(base, 'scripts', 'MoveFolder', 'untracked.txt');
    fs.writeFileSync(untracked, 'keep');
    assert.throws(
        () => workspace.moveFolder(['MoveFolder'], ['Other', 'MoveFolder']),
        /untracked files/,
    );
    assert.equal(fs.readFileSync(untracked, 'utf8'), 'keep');
    fs.unlinkSync(untracked);
    const nestedUntracked = path.join(base, 'scripts', 'MoveFolder', 'Nested', 'untracked.txt');
    fs.writeFileSync(nestedUntracked, 'keep');
    assert.throws(
        () => workspace.moveFolder(['MoveFolder'], ['Other', 'MoveFolder']),
        /untracked files/,
    );
    assert.equal(fs.readFileSync(nestedUntracked, 'utf8'), 'keep');
    assert.throws(() => workspace.moveFolder(['MoveFolder'], ['..', 'MoveFolder']), /Invalid/);
    workspace.moveFolder(['EmptyVirtual'], ['Somewhere', 'EmptyVirtual']);
    const configFile = configWorkspace.save({
        id: 'script-test',
        parts: ['script-test', 'config.json'],
        content: '{"enabled":true}',
    });
    assert.equal(configFile, path.join(base, 'configs', 'script-test', 'config.json'));
    assert.equal(fs.readFileSync(configFile, 'utf8'), '{"enabled":true}');
    assert.equal(fs.readFileSync(renamed, 'utf8'), 'External change');
    const external = path.join(base, 'external.lua');
    fs.writeFileSync(external, 'print("Hello!")');
    assert.throws(() => workspace.importFile(external, ['Imports'], 4), /size limit/);
    assert.throws(() => workspace.importFile(external, ['Imports'], -1), /size limit/);
    const emptyFile = path.join(base, 'empty.lua');
    fs.writeFileSync(emptyFile, '');
    assert.equal(workspace.importFile(emptyFile, ['Imports']).content, '');
    const largeFile = path.join(base, 'large.lua');
    fs.writeFileSync(largeFile, ' '.repeat(2 * 1024 * 1024));
    assert.equal(workspace.importFile(largeFile, ['Imports']).content.length, 2 * 1024 * 1024);
    fs.appendFileSync(largeFile, ' ');
    assert.throws(() => workspace.importFile(largeFile, ['Imports']), /size limit/);
    const imported = workspace.importFile(external, ['Imports']);
    const copied = workspace.createCopy(['Imports'], 'external.lua', imported.content);
    assert.notEqual(imported.parts.at(-1), copied.parts.at(-1));
    const reserved = workspace.save({
        id: 'reserved-copy-test',
        parts: ['Imports', 'Reserved.lua'],
        content: '-- reserved',
    });
    fs.unlinkSync(reserved);
    const reservedCopy = workspace.createCopy(['Imports'], 'reserved.lua', '-- new copy');
    assert.equal(reservedCopy.parts.at(-1), 'reserved-2.lua');
    const importedPath = workspace.reveal(imported);
    assert.equal(workspace.inspect([imported.id])[0].state, 'unchanged');
    fs.writeFileSync(importedPath, 'print("Updated!")');
    const change = workspace.inspect([imported.id])[0];
    assert.equal(change.state, 'modified');
    assert.throws(() => workspace.reload(imported.id, 'wrong'), /changed again/);
    assert.equal(workspace.reload(imported.id, change.digest).content, 'print("Updated!")');
    assert.equal(workspace.inspect([imported.id])[0].state, 'unchanged');
    const bin = path.join(base, 'recycled.lua');
    await workspace.trash(imported.id, (file) => fs.renameSync(file, bin));
    assert.equal(fs.existsSync(importedPath), false);
    assert.equal(fs.readFileSync(bin, 'utf8'), 'print("Updated!")');
    assert.equal(workspace.inspect([imported.id])[0].state, 'unmanaged');
    assert.equal(fs.readFileSync(external, 'utf8'), 'print("Hello!")');
});
