import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
    createReadStream,
    existsSync,
    readFileSync,
    readdirSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { listPackage } from '@electron/asar';

const root = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const release = path.join(root, 'release/editor');
const unpacked = path.join(release, 'win-unpacked');
const resources = path.join(unpacked, 'resources');
const archive = path.join(resources, 'app.asar');
const files = listPackage(archive);
assert(!existsSync(path.join(resources, 'examples')));
assert(
    !files.some((file) =>
        /catfood-mapper\.exe|catfood\.dll|badlion-quick|^[/\\]?examples(?:[/\\]|$)|^[/\\]?tests[/\\]editor[/\\]fixtures(?:[/\\]|$)/i.test(
            file,
        ),
    ),
);
assert(!existsSync(path.join(resources, 'catfood-mapper.exe')));
assert.deepEqual(readdirSync(path.join(resources, 'local-debugger')).sort(), [
    'bootstrap.lua',
    'catfood-local-sandbox.exe',
    'local-debugger.lua',
    'luajit.exe',
]);
for (const [source, target] of [
    ['LICENSE', 'licenses/Catfood-MIT.txt'],
    ['THIRD_PARTY_NOTICES.md', 'licenses/THIRD_PARTY_NOTICES.md'],
    ['docs/npm-runtime-notices.txt', 'licenses/npm-runtime-notices.txt'],
    ['docs/npm-dependency-licenses.md', 'licenses/npm-dependency-licenses.md'],
    ['native/payload/third_party/LuaJIT/COPYRIGHT', 'licenses/LuaJIT.txt'],
    ...['CascadiaMono', 'FiraCode', 'JetBrainsMono', 'Codicons', 'Codicons-Code'].map((font) => [
        `assets/fonts/${font}-LICENSE.txt`,
        `licenses/fonts/${font}-LICENSE.txt`,
    ]),
]) {
    assert.deepEqual(
        readFileSync(path.join(resources, target)),
        readFileSync(path.join(root, source)),
    );
}
for (const file of ['LICENSE.electron.txt', 'LICENSES.chromium.html']) {
    assert(statSync(path.join(unpacked, file)).size > 0);
}
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
env.CATFOOD_SMOKE_SNAPSHOT = path.join(root, 'tests/editor/fixtures/forge-snapshot.json');
const smoke = spawnSync(path.join(unpacked, 'Catfood.exe'), ['--smoke-test'], {
    env,
    stdio: 'inherit',
    windowsHide: true,
    timeout: 120000,
});
assert.equal(smoke.status, 0, smoke.error?.message || 'Packaged editor smoke test failed');
const zip = `Catfood-${version}-editor-win-x64.zip`;
const zipPath = path.join(release, zip);
const zipFiles = new Set(
    execFileSync('tar.exe', ['-tf', zipPath], { encoding: 'utf8' }).trim().split(/\r?\n/),
);
for (const file of [
    'Catfood.exe',
    'LICENSE.electron.txt',
    'LICENSES.chromium.html',
    'resources/app.asar',
    'resources/local-debugger/luajit.exe',
    'resources/local-debugger/catfood-local-sandbox.exe',
    'resources/local-debugger/bootstrap.lua',
    'resources/local-debugger/local-debugger.lua',
    'resources/licenses/Catfood-MIT.txt',
    'resources/licenses/THIRD_PARTY_NOTICES.md',
    'resources/licenses/LuaJIT.txt',
    'resources/licenses/npm-runtime-notices.txt',
    'resources/licenses/npm-dependency-licenses.md',
    ...['CascadiaMono', 'FiraCode', 'JetBrainsMono', 'Codicons', 'Codicons-Code'].map(
        (font) => `resources/licenses/fonts/${font}-LICENSE.txt`,
    ),
])
    assert(zipFiles.has(file), `ZIP is missing ${file}`);
assert(
    ![...zipFiles].some((file) =>
        /catfood-mapper\.exe|catfood\.dll|badlion-quick|^(?:resources[/\\])?examples(?:[/\\]|$)|forge-snapshot\.json$/i.test(
            file,
        ),
    ),
);
const hash = createHash('sha256');
for await (const chunk of createReadStream(zipPath)) hash.update(chunk);
const digest = hash.digest('hex');
writeFileSync(path.join(release, zip + '.sha256'), `${digest}  ${zip}\n`);
console.log('Standalone package verified; SHA-256 checksum written.');
