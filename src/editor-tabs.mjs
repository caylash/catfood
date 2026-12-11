const CLOSED_TAB_LIMIT = 50;

export const isJsonDocument = (item) => /\.json$/i.test(item?.name || '');

export function orderPinnedTabs(tabs, pinnedTabs) {
    const pinned = new Set(pinnedTabs);
    const { kept, closed } = partitionTabs(tabs, (id) => pinned.has(id));
    return [...kept, ...closed];
}

export function partitionTabs(tabs, shouldKeep) {
    const kept = [];
    const closed = [];
    for (const id of tabs) {
        (shouldKeep(id) ? kept : closed).push(id);
    }
    return { kept, closed };
}

export function normalizeTabState({ tabs, scripts, pinnedTabs, closedTabs, recent }) {
    const openIds = new Set(tabs);
    const documents = new Map(scripts.map((item) => [item.id, item]));
    const pinned = (Array.isArray(pinnedTabs) ? pinnedTabs : []).filter(
        (id) => openIds.has(id) && documents.has(id) && !isJsonDocument(documents.get(id)),
    );
    const history = Array.isArray(closedTabs) ? closedTabs : [...(recent || [])].reverse();
    return {
        pinnedTabs: pinned,
        tabs: orderPinnedTabs(tabs, pinned),
        closedTabs: [...new Set(history)]
            .filter((id) => !openIds.has(id) && documents.has(id))
            .slice(-CLOSED_TAB_LIMIT),
    };
}

export function nextUntitledName(scripts, tabs, extension) {
    const openIds = new Set(tabs);
    const usedNames = new Set(
        scripts
            .filter((item) => item.temporary && openIds.has(item.id))
            .map((item) => item.name.toLowerCase()),
    );
    let number = 1;
    while (usedNames.has(`untitled-${number}.${extension}`)) number++;
    return `untitled-${number}.${extension}`;
}

export function hasOpenNameConflict(item, scripts, tabs) {
    if (!item.temporary) return false;
    const openIds = new Set(tabs);
    const name = item.name.toLowerCase();
    return scripts.some(
        (other) =>
            other.id !== item.id &&
            other.temporary &&
            openIds.has(other.id) &&
            other.name.toLowerCase() === name,
    );
}

export function recordClosedTabs(history, ids) {
    const closing = new Set(ids);
    return [...history.filter((id) => !closing.has(id)), ...ids].slice(-CLOSED_TAB_LIMIT);
}

export function takeRecentClosedTab(history, tabs, scripts) {
    const openIds = new Set(tabs);
    const scriptIds = new Set(scripts.map((item) => item.id));
    const remaining = [...history];
    while (remaining.length) {
        const id = remaining.pop();
        if (!openIds.has(id) && scriptIds.has(id)) return { id, remaining };
    }
    return { id: null, remaining };
}

export function nextTabId(tabs, scripts, activeId, direction) {
    const scriptIds = new Set(scripts.map((item) => item.id));
    const valid = tabs.filter((id) => scriptIds.has(id));
    if (!valid.length) return undefined;
    const ordered = [null, ...valid];
    const current = Math.max(0, ordered.indexOf(activeId));
    return ordered[(current + direction + ordered.length) % ordered.length];
}
