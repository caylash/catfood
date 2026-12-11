import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const mode = process.argv[2];
if (!['--write', '--check'].includes(mode)) throw Error('Use --write or --check');
const root = path.resolve(import.meta.dirname, '..');
const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const rendererPackages = new Set([
    '@vscode/diff',
    'dompurify',
    'electron',
    'luaparse',
    'marked',
    'monaco-editor',
    'vite',
]);
const notices = [
    'Catfood: npm runtime and bundled editor notices',
    'Generated from package-lock.json and installed packages. Upstream text follows.',
];
const inventory = [
    '# npm dependency license inventory',
    '',
    'Generated from `package-lock.json`. Development and platform-optional packages are installed from npm, not distributed as source in this repository. The runtime notice file contains upstream notice texts for the editor distribution.',
    '',
    '| Lockfile path | Version | Declared license | Scope |',
    '| --- | --- | --- | --- |',
];
for (const [location, info] of Object.entries(lock.packages)) {
    if (!location || info.link) continue;
    if (!info.license) throw Error(`Missing declared license: ${location}`);
    const name = location.slice(location.lastIndexOf('node_modules/') + 'node_modules/'.length);
    const runtime =
        location.startsWith('node_modules/') && (!info.dev || rendererPackages.has(name));
    inventory.push(
        `| \`${location}\` | ${info.version} | ${info.license} | ${runtime ? 'Editor distribution' : 'Build / optional'} |`,
    );
    if (!runtime) continue;
    const directory = path.join(root, location);
    const installed = JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8'));
    if (installed.version !== info.version) throw Error(`Lockfile version mismatch: ${location}`);
    const files = readdirSync(directory, { withFileTypes: true })
        .filter(
            (entry) =>
                entry.isFile() &&
                /^(?:licen[cs]e|copying|copyright|notice|third[-_ ]?party)/i.test(entry.name),
        )
        .map((entry) => entry.name)
        .sort();
    if (!files.length) throw Error(`No upstream notice files found for ${location}`);
    for (const file of files) {
        notices.push(
            `${location}@${info.version} — ${file} (${info.license})`,
            readFileSync(path.join(directory, file), 'utf8').replace(/\r\n/g, '\n').trimEnd(),
        );
    }
}
for (const [file, contents] of [
    ['licenses/npm-dependency-licenses.md', inventory.join('\n') + '\n'],
    ['licenses/npm-runtime-notices.txt', notices.join('\n\n' + '='.repeat(78) + '\n\n') + '\n'],
]) {
    const destination = path.join(root, file);
    if (mode === '--write') writeFileSync(destination, contents);
    else if (readFileSync(destination, 'utf8').replace(/\r\n/g, '\n') !== contents) {
        console.error(`Outdated notices: ${file}`);
        process.exitCode = 1;
    }
}
