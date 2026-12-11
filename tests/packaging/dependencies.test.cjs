const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { Readable } = require('node:stream');
const { test } = require('node:test');
const { FileMatcher } = require('app-builder-lib/out/fileMatcher');

function temporaryDirectory(context) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-packaging-test-'));
    context.after(() => fs.rmSync(root, { recursive: true, force: true }));
    return root;
}

test('builder file patterns include sources and exclude private files', (context) => {
    const root = temporaryDirectory(context);
    const matcher = new FileMatcher(root, root, (pattern) => pattern, [
        '**/*',
        '!private/**',
        '!**/*.map',
    ]);
    const filter = matcher.createFilter();
    const file = { isDirectory: () => false };
    assert.equal(filter(path.join(root, 'main.cjs'), file), true);
    assert.equal(filter(path.join(root, '.config'), file), true);
    assert.equal(filter(path.join(root, 'private', 'settings.json'), file), false);
    assert.equal(filter(path.join(root, 'assets', 'app.js.map'), file), false);
});

test('tar remains compatible with builder and node-gyp archive calls', async (context) => {
    const root = temporaryDirectory(context);
    const source = path.join(root, 'source');
    fs.mkdirSync(path.join(source, 'headers'), { recursive: true });
    fs.writeFileSync(path.join(source, 'headers', 'fixture.h'), 'test header\n');
    const builderRequire = createRequire(require.resolve('app-builder-lib'));
    const rebuildRequire = createRequire(builderRequire.resolve('@electron/rebuild'));
    const gypRequire = createRequire(rebuildRequire.resolve('node-gyp/package.json'));
    const builderTar = builderRequire('tar');
    const gypTar = gypRequire('tar');
    const runner = rebuildRequire('node-gyp')();
    runner.parseArgv([process.execPath, 'node-gyp', 'rebuild', '--arch=x64']);
    assert.deepEqual(
        runner.todo.map((command) => command.name),
        ['rebuild'],
    );
    assert.equal(typeof runner.commands.configure, 'function');
    assert.equal(typeof runner.commands.build, 'function');
    const archive = path.join(root, 'headers.tar.gz');
    await builderTar.create({ file: archive, cwd: source, gzip: true }, ['headers']);

    const extracted = path.join(root, 'extracted');
    fs.mkdirSync(extracted);
    await gypTar.extract({ file: archive, cwd: extracted, strip: 1 });
    assert.equal(fs.readFileSync(path.join(extracted, 'fixture.h'), 'utf8'), 'test header\n');

    const streamed = path.join(root, 'streamed');
    fs.mkdirSync(streamed);
    const seen = [];
    const sourceStream = Readable.from(fs.readFileSync(archive));
    await gypTar.extract({
        input: sourceStream.iterator({ destroyOnReturn: false }),
        cwd: streamed,
        strip: 1,
        filter(name) {
            seen.push(name);
            return name.endsWith('.h');
        },
    });
    assert(seen.includes('headers/fixture.h'));
    assert.equal(fs.readFileSync(path.join(streamed, 'fixture.h'), 'utf8'), 'test header\n');
});
