import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function buildManifest(root) {
    const files = [];
    const pending = [root];
    while (pending.length) {
        const directory = pending.pop();
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
            const absolute = path.join(directory, entry.name);
            if (entry.isDirectory()) pending.push(absolute);
            else if (entry.isFile())
                files.push(path.relative(root, absolute).split(path.sep).join('/'));
            else throw Error('Unexpected build entry');
        }
    }
    return (
        files
            .sort()
            .map((file) => {
                const hash = createHash('sha256')
                    .update(readFileSync(path.join(root, file)))
                    .digest('hex');
                return `${hash}  ${file}`;
            })
            .join('\n') + '\n'
    );
}

if (
    process.argv[1] &&
    path.resolve(process.argv[1]) === path.join(import.meta.dirname, 'editor-build-integrity.mjs')
) {
    const projectRoot = path.resolve(import.meta.dirname, '..');
    const root = path.join(projectRoot, 'dist');
    const output = path.join(projectRoot, 'output', 'editor-build.sha256');
    const manifest = buildManifest(root);
    if (process.argv[2] === '--write') {
        mkdirSync(path.dirname(output), { recursive: true });
        writeFileSync(output, manifest);
        console.log('Editor checksums written');
    } else if (process.argv[2] === '--verify') {
        if (readFileSync(output, 'utf8') !== manifest) throw Error('Editor build differs');
        console.log('Editor checksums verified');
    } else throw Error('Use --write or --verify');
}
