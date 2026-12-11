const MAX_LOG_ENTRIES = 150;
const MAX_LOG_CHARS = 262144;

export function appendConsoleLog(logs, entry) {
    logs.push(entry);
    let first = logs.length - 1;
    let characters = entry.message.length;
    while (first > 0 && logs.length - first < MAX_LOG_ENTRIES) {
        const previousLength = logs[first - 1].message.length;
        if (characters + previousLength > MAX_LOG_CHARS) break;
        characters += previousLength;
        first--;
    }
    if (first > 0) logs.splice(0, first);
}

export function filterConsoleLogs(logs, filter) {
    const entries = [];
    for (const [index, log] of logs.entries()) {
        const matches =
            filter === 'all' ||
            (filter === 'info' ? !['error', 'success'].includes(log.kind) : log.kind === filter);
        if (matches) entries.push({ log, index });
    }
    return entries;
}

export function sameConsoleEntries(first, second) {
    return (
        first.length === second.length &&
        first.every(({ log, index }, i) => log === second[i].log && index === second[i].index)
    );
}

export function formatConsoleText(entries) {
    return entries.map(({ log }) => `${log.time}  ${log.message}`).join('\n');
}
