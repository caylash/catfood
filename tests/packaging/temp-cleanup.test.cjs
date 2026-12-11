const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const remove = require('rimraf');

function directory(context) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-temp-cleanup-test-'));
    context.after(() => fs.rmSync(root, { recursive: true, force: true }));
    return root;
}

test('cleanup treats glob characters as literal and leaves adjacent files intact', async (context) => {
    const root = directory(context);
    const target = path.join(root, 'item-[ab]-{x,y}');
    const sibling = path.join(root, 'item-a-x');
    fs.mkdirSync(target);
    fs.mkdirSync(sibling);
    fs.writeFileSync(path.join(target, 'nested.txt'), 'fixture');
    await new Promise((resolve, reject) =>
        remove(target, { maxBusyTries: 6 }, (error) => (error ? reject(error) : resolve())),
    );
    assert.equal(fs.existsSync(target), false);
    assert.equal(fs.existsSync(sibling), true);
    remove.sync(target, { maxBusyTries: 6 });
    remove.sync(sibling, { maxBusyTries: 6 });
    assert.deepEqual(fs.readdirSync(root), []);
});

test('cleanup unlinks directory links without deleting the target', (context) => {
    const root = directory(context);
    const target = path.join(root, 'kept');
    const link = path.join(root, 'removed-link');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'kept.txt'), 'fixture');
    fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
    remove.sync(link, { maxBusyTries: 6 });
    assert.equal(fs.existsSync(link), false);
    assert.equal(fs.readFileSync(path.join(target, 'kept.txt'), 'utf8'), 'fixture');
});

test('installer temp supports callback and synchronous cleanup through the adapter', async (context) => {
    const root = directory(context);
    const builderRequire = createRequire(require.resolve('app-builder-lib'));
    const squirrelRequire = createRequire(
        builderRequire.resolve('electron-builder-squirrel-windows'),
    );
    const installerRequire = createRequire(squirrelRequire.resolve('electron-winstaller'));
    const temp = installerRequire('temp').track();
    const tempRequire = createRequire(installerRequire.resolve('temp'));
    assert.equal(tempRequire('rimraf'), remove);
    context.after(() => temp.track(false));

    const folder = temp.mkdirSync({ dir: root, prefix: 'tracked-[ab]-' });
    fs.writeFileSync(path.join(folder, 'nested.txt'), 'fixture');
    const file = temp.openSync({ dir: root, prefix: 'tracked-file-' });
    fs.closeSync(file.fd);
    const result = await new Promise((resolve, reject) =>
        temp.cleanup((error, count) => (error ? reject(error) : resolve(count))),
    );
    assert.deepEqual(result, { files: 1, dirs: 1 });
    assert.equal(fs.existsSync(folder), false);
    assert.equal(fs.existsSync(file.path), false);

    const second = temp.mkdirSync({ dir: root, prefix: 'tracked-sync-' });
    fs.writeFileSync(path.join(second, 'nested.txt'), 'fixture');
    assert.deepEqual(temp.cleanupSync(), { files: 0, dirs: 1 });
    assert.equal(fs.existsSync(second), false);
});
