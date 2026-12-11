const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_INDEX_BYTES = 1024 * 1024;
const MAX_NAME_LENGTH = 95;
const MAX_FILE_PARTS = 18;
const MAX_FOLDER_DEPTH = 16;
const MAX_COPY_ATTEMPTS = 999;
const HISTORY_LIMIT = 20;
const MAX_INSPECT_FILES = 250;
const RESERVED_WINDOWS_NAME = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

const digest = (text) => createHash('sha256').update(text).digest('hex');
const validName = (name) =>
    typeof name === 'string' &&
    name.length <= MAX_NAME_LENGTH &&
    /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/.test(name) &&
    !/[ .]$/.test(name) &&
    !RESERVED_WINDOWS_NAME.test(name);
const pathKey = (parts) => parts.join('/').toLowerCase();
const samePath = (a, b) => pathKey(a) === pathKey(b);
const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9-]{1,100}$/.test(id);

function readBoundedFile(file, max, label = 'File') {
    const before = fs.lstatSync(file);
    const unavailable = () => Error(`${label} is unavailable or exceeds the size limit`);
    if (before.isSymbolicLink() || !before.isFile() || before.size > max) throw unavailable();
    const flags =
        fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
    const fd = fs.openSync(file, flags);
    try {
        const opened = fs.fstatSync(fd);
        if (!opened.isFile() || opened.size > max) throw unavailable();
        const changed = () => Error(`${label} changed while reading`);
        if (before.dev !== opened.dev || before.ino !== opened.ino) throw changed();
        const buffer = Buffer.alloc(opened.size + 1);
        let size = 0;
        while (size < buffer.length) {
            const count = fs.readSync(fd, buffer, size, buffer.length - size, size);
            if (count === 0) break;
            size += count;
        }
        if (size > max) throw unavailable();
        const after = fs.fstatSync(fd);
        if (
            size !== opened.size ||
            after.size !== opened.size ||
            after.mtimeMs !== opened.mtimeMs ||
            after.ctimeMs !== opened.ctimeMs
        )
            throw changed();
        return buffer.subarray(0, size);
    } finally {
        fs.closeSync(fd);
    }
}

function atomicWriteFile(file, data, { replace = true } = {}) {
    const temporary = path.join(path.dirname(file), `.catfood-${randomUUID()}.tmp`);
    const fd = fs.openSync(temporary, 'wx', 0o600);
    let committed = false;
    try {
        try {
            fs.writeFileSync(fd, data);
        } finally {
            fs.closeSync(fd);
        }
        if (replace) {
            fs.renameSync(temporary, file);
            committed = true;
        } else fs.linkSync(temporary, file);
    } finally {
        if (!committed && fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
}

function createWorkspace(base, { directory = 'scripts', manifestName = 'script-files.json' } = {}) {
    const root = path.join(base, directory);
    const manifest = path.join(base, manifestName);
    fs.mkdirSync(root, { recursive: true });
    if (fs.lstatSync(root).isSymbolicLink()) throw Error('Workspace directory cannot be a link');

    const readBounded = (file, max = MAX_FILE_BYTES) =>
        readBoundedFile(file, max, 'Workspace file');
    function validateParts(parts) {
        if (
            !Array.isArray(parts) ||
            !parts.length ||
            parts.length > MAX_FILE_PARTS ||
            !parts.every(validName) ||
            !/\.(?:lua|json)$/i.test(parts.at(-1))
        )
            throw Error('Invalid workspace filename or folder');
    }
    function resolveDirectories(parts, create) {
        const rootInfo = fs.lstatSync(root);
        if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory())
            throw Error('Workspace directory is unavailable');
        let current = root;
        for (const dir of parts) {
            current = path.join(current, dir);
            if (!fs.existsSync(current)) {
                if (!create) return path.join(root, ...parts);
                fs.mkdirSync(current);
            }
            const info = fs.lstatSync(current);
            if (info.isSymbolicLink() || !info.isDirectory())
                throw Error('Workspace folder is unavailable');
        }
        return current;
    }
    function resolveFile(parts, createFolders = true) {
        validateParts(parts);
        const current = resolveDirectories(parts.slice(0, -1), createFolders);
        const file = path.join(current, parts.at(-1));
        if (fs.existsSync(file)) {
            const info = fs.lstatSync(file);
            if (info.isSymbolicLink() || !info.isFile())
                throw Error('Workspace file is unavailable');
        }
        return file;
    }
    function resolveFolder(parts, create = false) {
        if (!Array.isArray(parts) || parts.length > MAX_FOLDER_DEPTH || !parts.every(validName))
            throw Error('Invalid workspace folder');
        return resolveDirectories(parts, create);
    }
    const withinFolder = (parts, prefix) =>
        parts.length >= prefix.length && samePath(parts.slice(0, prefix.length), prefix);
    function moveFolder(fromParts, toParts) {
        if (
            !Array.isArray(fromParts) ||
            !Array.isArray(toParts) ||
            !fromParts.length ||
            !toParts.length ||
            fromParts.at(-1) !== toParts.at(-1)
        )
            throw Error('Invalid folder move');
        const from = resolveFolder(fromParts),
            to = resolveFolder(toParts);
        if (samePath(fromParts, toParts) || withinFolder(toParts, fromParts))
            throw Error('A folder cannot be moved into itself');
        if (fs.existsSync(to)) throw Error('A folder already exists at the destination');
        const owned = readOwned(),
            moving = [];
        for (const [id, entry] of Object.entries(owned)) {
            if (withinFolder(entry.parts, fromParts)) {
                const parts = [...toParts, ...entry.parts.slice(fromParts.length)];
                validateParts(parts);
                if (!fs.existsSync(resolveFile(entry.parts, false)))
                    throw Error('A file in the folder is missing');
                moving.push({ id, entry, parts });
            } else if (withinFolder(entry.parts, toParts))
                throw Error('A file already owns the destination folder');
        }
        if (!fs.existsSync(from)) return;
        const managed = new Set(moving.map(({ entry }) => pathKey(entry.parts)));
        const pending = [fromParts];
        while (pending.length) {
            const parts = pending.pop();
            const currentFolder = resolveFolder(parts);
            for (const name of fs.readdirSync(currentFolder)) {
                const child = [...parts, name];
                const info = fs.lstatSync(path.join(currentFolder, name));
                if (info.isSymbolicLink()) throw Error('The folder contains a link');
                if (info.isDirectory()) pending.push(child);
                else if (!info.isFile() || !managed.has(pathKey(child))) {
                    throw Error('The folder contains untracked files');
                }
            }
        }
        resolveFolder(toParts.slice(0, -1), true);
        fs.renameSync(from, to);
        try {
            for (const { entry, parts } of moving) entry.parts = parts;
            if (moving.length) writeOwned(owned);
        } catch (error) {
            try {
                fs.renameSync(to, from);
            } catch {
                throw Error('Index save failed. Files at ' + to);
            }
            throw error;
        }
        for (const { id } of moving) observations.delete(id);
    }
    function readOwned() {
        if (!fs.existsSync(manifest)) return Object.create(null);
        if (fs.lstatSync(manifest).isSymbolicLink()) throw Error('Workspace index is unavailable');
        const value = JSON.parse(decodeSource(readBounded(manifest, MAX_INDEX_BYTES)));
        if (!value || typeof value !== 'object' || Array.isArray(value))
            throw Error('Invalid workspace index');
        const occupiedPaths = new Set();
        for (const [id, entry] of Object.entries(value)) {
            if (
                !validId(id) ||
                !entry ||
                typeof entry !== 'object' ||
                Array.isArray(entry) ||
                typeof entry.digest !== 'string' ||
                !/^[a-f0-9]{64}$/.test(entry.digest)
            )
                throw Error('Invalid workspace index entry');
            validateParts(entry.parts);
            const key = pathKey(entry.parts);
            if (occupiedPaths.has(key)) throw Error('Duplicate workspace filename in index');
            occupiedPaths.add(key);
        }
        return Object.assign(Object.create(null), value);
    }
    function encodeOwned(owned) {
        const text = JSON.stringify(owned);
        if (Buffer.byteLength(text) > MAX_INDEX_BYTES) throw Error('Workspace index too large');
        return text;
    }
    function ownerAtPath(owned, parts) {
        const key = pathKey(parts);
        return Object.entries(owned).find(([, entry]) => pathKey(entry.parts) === key);
    }
    function writeOwned(owned) {
        atomicWriteFile(manifest, encodeOwned(owned));
    }
    function versionDirectory(id, create = false) {
        if (!validId(id)) throw Error('Invalid file identity');
        const history = path.join(base, directory + '-history');
        const target = path.join(history, id);
        for (const folder of [history, target]) {
            if (!fs.existsSync(folder)) {
                if (!create) return null;
                fs.mkdirSync(folder);
            }
            const info = fs.lstatSync(folder);
            if (info.isSymbolicLink() || !info.isDirectory()) {
                throw Error('Local history directory is unavailable');
            }
        }
        return target;
    }
    const versionPattern = /^(\d{13})-([a-f0-9]{64})\.snapshot$/;
    function listVersions(dir) {
        if (!dir) return [];
        const versions = [];
        for (const key of fs.readdirSync(dir)) {
            const match = versionPattern.exec(key);
            if (match) versions.push({ key, time: Number(match[1]), digest: match[2] });
        }
        return versions.sort((a, b) => b.time - a.time || b.key.localeCompare(a.key));
    }
    function checkpoint(id, content) {
        const dir = versionDirectory(id, true),
            hash = digest(content),
            versions = listVersions(dir);
        if (versions[0]?.digest === hash) return;
        const key =
            String(Math.max(Date.now(), (versions[0]?.time || 0) + 1)).padStart(13, '0') +
            '-' +
            hash +
            '.snapshot';
        atomicWriteFile(path.join(dir, key), content);
        for (const previous of versions.slice(HISTORY_LIMIT - 1)) {
            const file = path.join(dir, previous.key),
                info = fs.lstatSync(file);
            if (info.isFile() && !info.isSymbolicLink()) fs.unlinkSync(file);
        }
    }
    function history(id) {
        if (!ownerFor(id)) return [];
        return listVersions(versionDirectory(id)).slice(0, HISTORY_LIMIT);
    }
    function readVersion(id, key) {
        const match = typeof key === 'string' ? versionPattern.exec(key) : null;
        if (!ownerFor(id) || !match) throw Error('Invalid local history version');
        const dir = versionDirectory(id);
        if (!dir) throw Error('Local history is unavailable');
        const content = readBounded(path.join(dir, key));
        if (digest(content) !== match[2]) throw Error('Local history version is corrupted');
        return decodeSource(content);
    }
    function rollbackSave({
        file,
        source,
        original,
        originalDigest,
        writtenDigest,
        moved,
        written,
    }) {
        if (written) {
            if (digest(readBounded(file)) !== writtenDigest)
                throw Error('File changed during rollback');
            if (original === null) fs.unlinkSync(file);
            else atomicWriteFile(file, original);
        }
        if (moved) {
            if (fs.existsSync(source) || digest(readBounded(file)) !== originalDigest) {
                throw Error('Move rollback failed');
            }
            fs.renameSync(file, source);
        }
    }

    function save(record) {
        if (
            !record ||
            !validId(record.id) ||
            typeof record.content !== 'string' ||
            Buffer.byteLength(record.content) > MAX_FILE_BYTES
        ) {
            throw Error('Invalid script or size limit exceeded');
        }
        const { id, parts, content } = record;
        validateParts(parts);
        const owned = readOwned();
        const previous = ownerFor(id, owned);
        const occupied = ownerAtPath(owned, parts);
        if (occupied && occupied[0] !== id) throw Error('A script already owns this filename');

        const file = resolveFile(parts);
        const moving = Boolean(previous && !samePath(previous.parts, parts));
        const source = moving ? resolveFile(previous.parts, false) : file;
        if (previous && !fs.existsSync(source)) {
            throw Error(
                moving
                    ? 'File removed outside Catfood'
                    : 'File removed outside Catfood. Use Save As.',
            );
        }
        if (moving && fs.existsSync(file)) throw Error('A file already exists with that name');

        const original = fs.existsSync(source) ? readBounded(source) : null;
        const originalDigest = original === null ? null : digest(original);
        const hash = digest(content);
        if (moving && originalDigest !== previous.digest)
            throw Error('File changed outside Catfood');
        if (
            originalDigest !== null &&
            originalDigest !== hash &&
            originalDigest !== previous?.digest
        ) {
            throw Error('File changed outside Catfood');
        }
        const needsWrite = originalDigest !== hash;
        owned[id] = { parts, digest: hash };
        const indexData = encodeOwned(owned);
        if (original !== null && needsWrite) checkpoint(id, original);

        let moved = false;
        let written = false;
        try {
            if (moving) {
                fs.renameSync(source, file);
                moved = true;
            }
            if (needsWrite) {
                atomicWriteFile(file, content);
                written = true;
            }
            atomicWriteFile(manifest, indexData);
            observations.delete(id);
            return file;
        } catch (error) {
            try {
                rollbackSave({
                    file,
                    source,
                    original,
                    originalDigest,
                    writtenDigest: hash,
                    moved,
                    written,
                });
            } catch (rollbackError) {
                throw new AggregateError([error, rollbackError], 'Save rollback failed');
            }
            throw error;
        }
    }
    function reveal(record) {
        if (!record || !validId(record.id)) throw Error('Invalid script');
        const previous = ownerFor(record.id);
        if (previous) {
            const file = resolveFile(previous.parts);
            if (fs.existsSync(file)) return file;
        }
        return save(record);
    }
    const observations = new Map();
    function ownerFor(id, owned = readOwned()) {
        if (!validId(id)) throw Error('Invalid file identity');
        return Object.hasOwn(owned, id) ? owned[id] : null;
    }
    function inspectOne(id, owned) {
        const entry = ownerFor(id, owned);
        if (!entry) return { id, state: 'unmanaged' };
        const file = resolveFile(entry.parts, false);
        if (!fs.existsSync(file)) return { id, state: 'missing', parts: entry.parts };
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_FILE_BYTES)
            throw Error('Workspace file is unavailable or exceeds the size limit');
        const key = [file, stat.size, stat.mtimeMs, stat.ctimeMs, entry.digest].join('|');
        const cached = observations.get(id);
        const actual = cached?.key === key ? cached.digest : digest(readBounded(file));
        observations.set(id, { key, digest: actual });
        return {
            id,
            state: actual === entry.digest ? 'unchanged' : 'modified',
            digest: actual,
            parts: entry.parts,
        };
    }
    function inspect(ids) {
        if (!Array.isArray(ids) || ids.length > MAX_INSPECT_FILES)
            throw Error('Invalid workspace inspection request');
        const owned = readOwned();
        return ids.map((id) => {
            try {
                return inspectOne(id, owned);
            } catch (error) {
                return { id, state: 'error', error: error.message };
            }
        });
    }
    function decodeSource(buffer) {
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
        } catch {
            throw Error('Invalid UTF-8 text');
        }
    }
    function reload(id, expectedDigest) {
        const owned = readOwned(),
            entry = ownerFor(id, owned);
        if (!entry) throw Error('The file is not managed by Catfood');
        const file = resolveFile(entry.parts, false),
            buffer = readBounded(file),
            actual = digest(buffer);
        if (actual !== expectedDigest) throw Error('File changed again. Reload it.');
        const content = decodeSource(buffer);
        entry.digest = actual;
        writeOwned(owned);
        observations.delete(id);
        return { id, parts: entry.parts, content, digest: actual };
    }
    function safeName(name) {
        const extension = /\.json$/i.test(name) ? '.json' : '.lua';
        let stem = path
            .basename(name, path.extname(name))
            .replace(/[^A-Za-z0-9 _.-]/g, '_')
            .replace(/^[^A-Za-z0-9]+|[ .]+$/g, '');
        if (!stem) stem = 'file';
        if (RESERVED_WINDOWS_NAME.test(stem)) stem = 'file-' + stem;
        return stem.slice(0, MAX_NAME_LENGTH - extension.length) + extension;
    }
    function createCopy(folderParts, name, content) {
        if (
            !Array.isArray(folderParts) ||
            folderParts.length >= MAX_FILE_PARTS ||
            !folderParts.every(validName) ||
            typeof name !== 'string' ||
            typeof content !== 'string' ||
            Buffer.byteLength(content) > MAX_FILE_BYTES ||
            !/\.(?:lua|json)$/i.test(name)
        )
            throw Error('Invalid file copy');
        const safe = safeName(name),
            extension = path.extname(safe),
            stem = safe.slice(0, -extension.length),
            owned = readOwned();
        const occupied = new Set(Object.values(owned).map((entry) => pathKey(entry.parts)));
        for (let index = 1; index <= MAX_COPY_ATTEMPTS; index++) {
            const suffix = index === 1 ? '' : '-' + index;
            const filename =
                stem.slice(0, MAX_NAME_LENGTH - extension.length - suffix.length) +
                suffix +
                extension;
            const parts = [...folderParts, filename],
                file = resolveFile(parts);
            if (fs.existsSync(file) || occupied.has(pathKey(parts))) continue;
            const id = 'script-' + randomUUID();
            save({ id, parts, content });
            return { id, parts, content };
        }
        throw Error('Could not find an unused filename');
    }
    function importFile(file, folderParts, maxBytes = MAX_FILE_BYTES) {
        if (typeof file !== 'string' || !path.isAbsolute(file) || !/\.(?:lua|json)$/i.test(file))
            throw Error('Choose a Lua or JSON file');
        if (!Number.isSafeInteger(maxBytes) || maxBytes < 0 || maxBytes > MAX_FILE_BYTES)
            throw Error('Invalid file import size limit');
        const buffer = readBounded(file, maxBytes),
            content = decodeSource(buffer),
            owned = readOwned(),
            relative = path.relative(root, file);
        if (
            relative &&
            relative !== '..' &&
            !relative.startsWith('..' + path.sep) &&
            !path.isAbsolute(relative)
        ) {
            const parts = relative.split(path.sep);
            const entry = ownerAtPath(owned, parts);
            if (entry) {
                const actual = digest(buffer);
                return {
                    id: entry[0],
                    parts: entry[1].parts,
                    content,
                    existing: true,
                    digest: actual,
                    changed: actual !== entry[1].digest,
                };
            }
        }
        return createCopy(folderParts, path.basename(file), content);
    }
    async function trash(id, moveToTrash) {
        const owned = readOwned(),
            entry = ownerFor(id, owned);
        if (!entry) throw Error('The file is not managed by Catfood');
        const file = resolveFile(entry.parts, false);
        if (fs.existsSync(file)) {
            if (digest(readBounded(file)) !== entry.digest)
                throw Error('File changed outside Catfood. Reload it.');
            await moveToTrash(file);
        }
        const latest = readOwned(),
            current = ownerFor(id, latest);
        if (!current || !samePath(current.parts, entry.parts) || current.digest !== entry.digest)
            throw Error('Workspace ownership changed during deletion');
        delete latest[id];
        writeOwned(latest);
        observations.delete(id);
        return { id };
    }
    return {
        save,
        reveal,
        inspect,
        reload,
        createCopy,
        importFile,
        trash,
        history,
        readVersion,
        moveFolder,
        prepareSavePath: (parts) => resolveFile(parts),
    };
}
module.exports = { createWorkspace, readBoundedFile, atomicWriteFile };
