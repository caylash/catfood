const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { build, Platform, Arch } = require('electron-builder');
const asar = require('@electron/asar');

test(
    'builder packages an isolated fixture with the requested exclusions',
    {
        skip: process.platform !== 'win32',
        timeout: 120000,
    },
    async (context) => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-builder-test-'));
        context.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
        const project = path.join(root, 'app');
        fs.mkdirSync(path.join(project, 'private'), { recursive: true });
        fs.writeFileSync(
            path.join(project, 'package.json'),
            JSON.stringify({
                name: 'packaging-fixture',
                version: '1.0.0',
                main: 'main.cjs',
                description: 'Packaging compatibility fixture',
                author: 'Fixture',
            }),
        );
        fs.writeFileSync(path.join(project, 'main.cjs'), 'console.log("Fixture");\n');
        fs.writeFileSync(path.join(project, 'private', 'excluded.txt'), 'test fixture');
        await build({
            projectDir: project,
            targets: Platform.WINDOWS.createTarget(['dir'], Arch.x64),
            publish: 'never',
            config: {
                appId: 'test.catfood.packaging',
                productName: 'Packaging Fixture',
                directories: { output: path.join(root, 'built') },
                electronDist: path.dirname(require('electron')),
                electronVersion: require('electron/package.json').version,
                npmRebuild: false,
                asar: true,
                files: ['main.cjs', 'package.json'],
                win: { signAndEditExecutable: false },
            },
        });
        const archive = path.join(root, 'built', 'win-unpacked', 'resources', 'app.asar');
        assert.equal(asar.extractFile(archive, 'main.cjs').toString(), 'console.log("Fixture");\n');
        assert(!asar.listPackage(archive).some((file) => file.includes('excluded.txt')));
    },
);
