import luaparse from 'luaparse';

const MAX_LUA_SOURCE_LENGTH = 256_000;
const MAX_FORMAT_LENGTH = 2_000_000;
const MAX_FORMAT_DEPTH = 1000;
const MAX_TAB_SIZE = 16;

const parse = (source) =>
    source.length <= MAX_LUA_SOURCE_LENGTH
        ? luaparse.parse(source, {
              luaVersion: 'LuaJIT',
              ranges: true,
              locations: true,
              scope: true,
              comments: true,
          })
        : null;
const reserved = new Set(
    'and break do else elseif end false for function goto if in local nil not or repeat return then true until while'.split(
        ' ',
    ),
);

export function localBindings(source) {
    let ast;
    try {
        ast = parse(source);
    } catch {
        return null;
    }
    if (!ast) return null;
    const groups = [],
        names = new Set(),
        globals = [],
        globalNames = new Map();
    const child = (parent) => ({ parent, bindings: new Map() });
    const declare = (node, scope) => {
        if (!node?.name) return;
        names.add(node.name);
        const group = { name: node.name, ranges: [node.range] };
        groups.push(group);
        scope.bindings.set(node.name, group);
    };
    const reference = (node, scope) => {
        names.add(node.name);
        for (let s = scope; s; s = s.parent) {
            if (s.bindings.has(node.name)) {
                s.bindings.get(node.name)?.ranges.push(node.range);
                return;
            }
        }
        let group = globalNames.get(node.name);
        if (!group) {
            group = { name: node.name, ranges: [], global: true };
            globalNames.set(node.name, group);
            globals.push(group);
        }
        group.ranges.push(node.range);
    };
    const body = (nodes, scope) => {
        for (const node of nodes || []) walk(node, scope);
    };
    const walk = (node, scope) => {
        if (!node?.type) return;
        switch (node.type) {
            case 'Identifier':
                reference(node, scope);
                return;
            case 'LocalStatement':
                body(node.init, scope);
                for (const v of node.variables) declare(v, scope);
                return;
            case 'FunctionDeclaration': {
                if (node.isLocal) declare(node.identifier, scope);
                else walk(node.identifier, scope);
                const inner = child(scope);
                if (node.identifier?.indexer === ':') inner.bindings.set('self', null);
                for (const param of node.parameters) declare(param, inner);
                body(node.body, inner);
                return;
            }
            case 'ForNumericStatement':
            case 'ForGenericStatement': {
                for (const exp of [node.start, node.end, node.step, ...(node.iterators || [])])
                    walk(exp, scope);
                const inner = child(scope);
                for (const v of node.variables || [node.variable]) declare(v, inner);
                body(node.body, inner);
                return;
            }
            case 'IfStatement':
                for (const clause of node.clauses) {
                    walk(clause.condition, scope);
                    body(clause.body, child(scope));
                }
                return;
            case 'WhileStatement':
                walk(node.condition, scope);
                body(node.body, child(scope));
                return;
            case 'DoStatement':
                body(node.body, child(scope));
                return;
            case 'RepeatStatement': {
                const inner = child(scope);
                body(node.body, inner);
                walk(node.condition, inner);
                return;
            }
            case 'MemberExpression':
                walk(node.base, scope);
                return;
            case 'TableKeyString':
                walk(node.value, scope);
                return;
            case 'LabelStatement':
            case 'GotoStatement':
                return;
            default:
                for (const [key, value] of Object.entries(node)) {
                    if (['loc', 'range', 'comments', 'globals'].includes(key)) continue;
                    if (Array.isArray(value)) body(value, scope);
                    else if (value?.type) walk(value, scope);
                }
        }
    };
    try {
        body(ast.body, child(null));
    } catch {
        return null;
    }
    return { groups, names, globals };
}
export function findReferences(source, offset) {
    const bindings = localBindings(source);
    if (!bindings) return { error: 'Fix Lua syntax before finding references.' };
    const group = [...bindings.groups, ...bindings.globals].find((g) =>
        g.ranges.some(([start, end]) => offset >= start && offset <= end),
    );
    if (!group) return { error: 'Select a Lua variable or function name.' };
    const ranges = group.ranges
        .map((range, index) => ({ range, declaration: !group.global && index === 0 }))
        .sort((a, b) => a.range[0] - b.range[0]);
    return { name: group.name, ranges };
}
export function renameLocal(source, offset, newName) {
    const bindings = localBindings(source);
    if (!bindings) return { error: 'Fix Lua syntax before renaming symbols.' };
    const group = bindings.groups.find((g) =>
        g.ranges.some(([start, end]) => offset >= start && offset <= end),
    );
    if (!group) return { error: 'Select a local variable, parameter or local function.' };
    if (newName === undefined) return { group };
    if (!/^[A-Za-z_]\w*$/.test(newName) || reserved.has(newName) || newName === 'self')
        return { error: 'Enter a valid Lua identifier other than self.' };
    if (newName !== group.name && bindings.names.has(newName))
        return {
            error: 'That name already occurs in this script. Choose an unused name to avoid changing scope.',
        };
    return { group, edits: group.ranges.map((range) => ({ range, text: newName })) };
}

function tokens(source) {
    luaparse.parse(source, { wait: true, luaVersion: 'LuaJIT', ranges: true, comments: true });
    const out = [];
    for (;;) {
        const token = luaparse.lex();
        if (token.type === luaparse.tokenTypes.EOF) break;
        out.push({ ...token, raw: source.slice(...token.range) });
    }
    return out;
}
const isSyntax = (t) =>
    t && (t.type === luaparse.tokenTypes.Keyword || t.type === luaparse.tokenTypes.Punctuator);
const opening = new Set(['function', 'then', 'do', 'repeat', 'else', '(', '[', '{']);
const closing = new Set(['end', 'until', 'else', 'elseif', ')', ']', '}']);
function spaceBetween(left, right, unary) {
    const a = isSyntax(left) ? left.value : '',
        b = isSyntax(right) ? right.value : '';
    if (unary.has(left.range[0]) && ['-', '~'].includes(a) && !(a === '-' && b === '-')) return '';
    if ([',', ';', ')', ']', '.', ':'].includes(b) || ['(', '[', '.', ':', '#'].includes(a))
        return '';
    if (
        b === '[' &&
        !['=', 'return', 'in', ',', 'then', 'do', '+', '-', '*', '/', '..'].includes(a)
    )
        return '';
    if (b === '(' && (left.type === luaparse.tokenTypes.Identifier || [')', ']'].includes(a)))
        return '';
    if (a === '{' && b === '}') return '';
    return ' ';
}
export function formatLua(source, tabSize = 4, insertSpaces = true) {
    let ast, all;
    try {
        ast = parse(source);
        if (!ast) return null;
        all = tokens(source);
    } catch {
        return null;
    }
    const unary = new Set(),
        stack = [ast];
    while (stack.length) {
        const node = stack.pop();
        if (Array.isArray(node)) {
            for (const item of node) if (item?.type) stack.push(item);
            continue;
        }
        if (!node?.type) continue;
        if (node.type === 'UnaryExpression') unary.add(node.range[0]);
        for (const value of Object.values(node)) {
            if (Array.isArray(value) || value?.type) stack.push(value);
        }
    }
    const lines = source.split(/\r?\n/),
        byLine = new Map(),
        protectedLines = new Set();
    for (const region of [
        ...all.filter((t) => t.raw.includes('\n')).map((t) => t),
        ...(ast.comments || []),
    ]) {
        const [start, end] = region.range;
        const first = region.loc?.start.line ?? region.line,
            last = first + source.slice(start, end).split('\n').length - 1;
        for (let i = first + 1; i <= last; i++) protectedLines.add(i);
    }
    for (const t of all) {
        if (!byLine.has(t.line)) byLine.set(t.line, []);
        byLine.get(t.line).push(t);
    }
    let depth = 0;
    const indent = insertSpaces ? ' '.repeat(Math.min(MAX_TAB_SIZE, Math.max(1, tabSize))) : '\t';
    const output = lines.map((line, index) => {
        const lineTokens = byLine.get(index + 1) || [];
        let leading = 0;
        for (const t of lineTokens) {
            if (isSyntax(t) && closing.has(t.value)) leading++;
            else break;
        }
        const level = Math.max(0, depth - leading);
        for (const t of lineTokens)
            if (isSyntax(t)) {
                if (closing.has(t.value)) depth = Math.max(0, depth - 1);
                if (opening.has(t.value)) depth++;
            }
        if (protectedLines.has(index + 1)) return line;
        // Preserve literal and comment bytes.
        for (let i = lineTokens.length - 1; i > 0; i--) {
            const left = lineTokens[i - 1],
                right = lineTokens[i];
            const start = left.range[1] - left.lineStart,
                end = right.range[0] - right.lineStart;
            if (left.raw.includes('\n') || end < start || !/^[ \t]*$/.test(line.slice(start, end)))
                continue;
            line = line.slice(0, start) + spaceBetween(left, right, unary) + line.slice(end);
        }
        return line.trim() ? indent.repeat(level) + line.trimStart() : '';
    });
    const result = output.join(source.includes('\r\n') ? '\r\n' : '\n');
    if (result.length > MAX_FORMAT_LENGTH) return null;
    try {
        const next = parse(result);
        if (
            !next ||
            JSON.stringify(tokens(result).map((t) => t.raw)) !==
                JSON.stringify(all.map((t) => t.raw))
        )
            return null;
        if (
            JSON.stringify(next.comments.map((c) => c.raw)) !==
            JSON.stringify(ast.comments.map((c) => c.raw))
        )
            return null;
        return result;
    } catch {
        return null;
    }
}

export function formatJson(source, tabSize = 4, insertSpaces = true) {
    if (source.length > MAX_FORMAT_LENGTH) return null;
    try {
        JSON.parse(source);
    } catch {
        return null;
    }
    // Preserve numeric spellings, order and duplicate keys.
    const all = source.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g) || [];
    const unit = insertSpaces ? ' '.repeat(Math.min(MAX_TAB_SIZE, Math.max(1, tabSize))) : '\t',
        eol = source.includes('\r\n') ? '\r\n' : '\n';
    let depth = 0,
        result = '';
    const newline = () => eol + unit.repeat(depth);
    for (let i = 0; i < all.length; i++) {
        if (result.length > MAX_FORMAT_LENGTH || depth > MAX_FORMAT_DEPTH) return null;
        const token = all[i],
            previous = all[i - 1],
            next = all[i + 1];
        if (token === '{' || token === '[') {
            result += token;
            if (next !== (token === '{' ? '}' : ']')) {
                depth++;
                result += newline();
            }
        } else if (token === '}' || token === ']') {
            if (previous !== (token === '}' ? '{' : '[')) {
                depth--;
                result += newline();
            }
            result += token;
        } else if (token === ',') result += token + newline();
        else if (token === ':') result += ': ';
        else result += token;
    }
    return result + (source.endsWith('\n') ? eol : '');
}
