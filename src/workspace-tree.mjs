export function treeOrderKey(parent) {
    return parent ?? '$root';
}

const MAX_FOLDER_ANCESTORS = 20;
const MAX_FOLDER_DEPTH = 16;

export function createFolderIndex(folders) {
    const foldersById = new Map();
    for (const folder of folders) {
        if (!foldersById.has(folder.id)) foldersById.set(folder.id, folder);
    }

    function ancestors(id) {
        const result = [];
        const visited = new Set();
        let current = id;
        while (current && result.length < MAX_FOLDER_ANCESTORS && !visited.has(current)) {
            const folder = foldersById.get(current);
            if (!folder) break;
            result.push(folder);
            visited.add(current);
            current = folder.parentId;
        }
        return result;
    }

    function path(id) {
        return ancestors(id)
            .reverse()
            .map((folder) => folder.name)
            .join('/');
    }

    return {
        ancestors,
        path,
        get: (id) => foldersById.get(id),
        isWithin: (id, ancestor) => ancestors(id).some((folder) => folder.id === ancestor),
    };
}

export function ensureFolderPath(folders, parts, createId = () => `folder-${crypto.randomUUID()}`) {
    const byParent = new Map();
    function add(folder) {
        const parent = folder.parentId ?? null;
        if (!byParent.has(parent)) byParent.set(parent, new Map());
        const siblings = byParent.get(parent);
        const key = folder.name.toLowerCase();
        if (!siblings.has(key)) siblings.set(key, folder);
    }
    for (const folder of folders) add(folder);
    let parent = null;
    for (const name of parts) {
        let folder = byParent.get(parent)?.get(name.toLowerCase());
        if (!folder) {
            folder = { id: createId(), name, parentId: parent, expanded: true };
            folders.push(folder);
            add(folder);
        }
        parent = folder.id;
    }
    return parent;
}

export function canMoveFolder(folders, scripts, id, parent) {
    const index = createFolderIndex(folders);
    const folder = index.get(id);
    if (!folder || (folder.parentId ?? null) === parent || (parent !== null && !index.get(parent)))
        return false;
    const parentAncestors = index.ancestors(parent);
    if (parentAncestors.some((item) => item.id === id)) return false;
    const name = folder.name.toLowerCase();
    const folderConflict = folders.some(
        (item) =>
            item.id !== id &&
            (item.parentId ?? null) === parent &&
            item.name.toLowerCase() === name,
    );
    const fileConflict = scripts.some(
        (item) =>
            !item.temporary &&
            !item.configFor &&
            (item.folderId ?? null) === parent &&
            item.name.toLowerCase() === name,
    );
    if (folderConflict || fileConflict) return false;
    const newDepth = parentAncestors.length + 1;
    for (const candidate of folders) {
        const relativeDepth = index.ancestors(candidate.id).findIndex((item) => item.id === id);
        if (relativeDepth >= 0 && newDepth + relativeDepth > MAX_FOLDER_DEPTH) return false;
    }
    return true;
}

export function reorderIds(ids, source, target, after) {
    if (source === target || !ids.includes(source) || !ids.includes(target)) return ids;
    const ordered = ids.filter((id) => id !== source);
    ordered.splice(ordered.indexOf(target) + (after ? 1 : 0), 0, source);
    return ordered;
}

export function createExplorerIndex(folders, scripts, explorerOrder) {
    const childrenByParent = new Map();
    const folderIndex = createFolderIndex(folders);

    function add(parent, kind, item) {
        const key = parent ?? null;
        if (!childrenByParent.has(key)) childrenByParent.set(key, []);
        childrenByParent.get(key).push({ kind, item });
    }

    for (const folder of folders) {
        add(folder.parentId, 'folder', folder);
    }
    for (const file of scripts) {
        if (!file.temporary && !file.configFor) add(file.folderId, 'file', file);
    }

    function children(parent) {
        const entries = childrenByParent.get(parent) ?? [];
        const order = explorerOrder[treeOrderKey(parent)] ?? [];
        const ranks = new Map(order.map((id, index) => [id, index]));
        return [...entries].sort((a, b) => {
            const rankA = ranks.get(a.item.id) ?? Infinity;
            const rankB = ranks.get(b.item.id) ?? Infinity;
            if (rankA !== rankB) return rankA - rankB;
            if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
            return a.item.name.localeCompare(b.item.name);
        });
    }

    return { children, path: folderIndex.path };
}
