export function luaErrorLine(message) {
    const match = /^\s*(?:\[string "Catfood"\]|Catfood):(\d+):/.exec(message);
    const line = match ? Number(match[1]) : null;
    return Number.isSafeInteger(line) && line > 0 && line <= 1000000 ? line : null;
}
