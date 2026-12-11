const MAX_CONTENT_MATCHES = 100;
const SNIPPET_CONTEXT = 35;
const SNIPPET_LENGTH = 135;

export function searchFileNames(scripts, query) {
    const text = query.toLowerCase();
    return scripts.filter((item) => item.name.toLowerCase().includes(text));
}

export function searchSavedFiles(scripts, query) {
    const text = query.toLowerCase();
    if (!text.trim()) return [];
    const matches = [];
    for (const item of scripts) {
        if (item.temporary) continue;
        const lines = item.content.split(/\r?\n/);
        for (let index = 0; index < lines.length; index++) {
            const line = lines[index];
            const column = line.toLowerCase().indexOf(text);
            if (column < 0) continue;
            const start = Math.max(0, column - SNIPPET_CONTEXT);
            const snippet = (start ? '...' : '') + line.slice(start, start + SNIPPET_LENGTH);
            matches.push({ item, line: index + 1, column: column + 1, snippet });
            if (matches.length === MAX_CONTENT_MATCHES) return matches;
        }
    }
    return matches;
}
