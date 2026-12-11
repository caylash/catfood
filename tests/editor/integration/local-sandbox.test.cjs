const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const projectRoot = path.resolve(__dirname, '../../..');
const { spawnSync } = require('node:child_process');
const {
    createLocalDebugger,
    stageLocalDebugger,
    sandboxEnvironment,
} = require('../../../local-debugger.cjs');

const standaloneWorker = path.join(projectRoot, 'output/standalone-luajit/luajit.exe');
const executable =
    process.env.CATFOOD_LOCAL_LUAJIT ||
    (fs.existsSync(standaloneWorker)
        ? standaloneWorker
        : path.join(projectRoot, 'native/payload/build/luajit/src/luajit.exe'));
const launcher = path.join(projectRoot, 'local-sandbox/build/Release/catfood-local-sandbox.exe');
const bootstrap = path.join(projectRoot, 'native/payload/bootstrap.lua');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-sandbox-test-'));
let stage;
try {
    const canary = path.join(root, 'private.txt');
    fs.writeFileSync(canary, 'test fixture');
    const driver = path.join(root, 'probe.lua');
    fs.writeFileSync(
        driver,
        [
            'local canary = io.read("*l")',
            'assert(os.getenv("CATFOOD_TEST_SECRET") == nil)',
            'local private = io.open(canary, "rb")',
            'assert(not private, "Private fixture readable")',
            'local resource = assert(io.open(arg[1], "rb"))',
            'resource:close()',
            'local writable = io.open(arg[1], "ab")',
            'assert(not writable, "Sandbox resource writable")',
            'print("Sandbox policy passed")',
        ].join('\n'),
    );
    stage = stageLocalDebugger({ executable, driver, bootstrap });
    const env = sandboxEnvironment({ ...process.env, CATFOOD_TEST_SECRET: 'test-only' });
    const result = spawnSync(launcher, [stage.directory], {
        input: canary + '\n',
        encoding: 'utf8',
        cwd: stage.directory,
        env,
        windowsHide: true,
        timeout: 10000,
    });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    assert.match(result.stdout, /Sandbox policy passed/);
    const missing = createLocalDebugger({
        executable,
        driver,
        bootstrap,
        launcher: path.join(root, 'missing.exe'),
        send() {},
    });
    assert.deepEqual(missing.start({ source: 'print(1)', breakpoints: [] }), {
        ok: false,
        error: 'Sandbox unavailable',
    });
    console.log('Sandbox isolation tests passed');
} finally {
    stage?.cleanup();
    fs.rmSync(root, { recursive: true, force: true });
}
