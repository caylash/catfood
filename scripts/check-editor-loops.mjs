import { globSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from 'acorn';

const loopTypes = new Set([
    'ForStatement',
    'ForOfStatement',
    'ForInStatement',
    'WhileStatement',
    'DoWhileStatement',
]);
const functionTypes = new Set([
    'FunctionDeclaration',
    'FunctionExpression',
    'ArrowFunctionExpression',
]);
const iteratorMethods = new Set([
    'map',
    'flatMap',
    'filter',
    'forEach',
    'find',
    'findLast',
    'findIndex',
    'findLastIndex',
    'some',
    'every',
    'reduce',
    'reduceRight',
    'sort',
    'toSorted',
]);

export function findDeepLoops(source, sourceType = 'module') {
    const root = parse(source, { ecmaVersion: 'latest', sourceType, locations: true });
    const violations = [];

    function visit(node, depth = 0, iteratorCallback = false) {
        if (!node?.type) return;
        if (functionTypes.has(node.type)) depth = iteratorCallback ? depth + 1 : 0;
        if (loopTypes.has(node.type)) depth++;
        if (depth > 2 && (loopTypes.has(node.type) || iteratorCallback)) {
            violations.push({ line: node.loc.start.line, depth });
        }

        const callee = node.type === 'CallExpression' ? node.callee : null;
        const method =
            callee?.type === 'MemberExpression'
                ? callee.computed
                    ? callee.property.value
                    : callee.property.name
                : null;
        for (const child of Object.values(node).flat()) {
            if (!child?.type) continue;
            const callback =
                iteratorMethods.has(method) &&
                node.arguments.includes(child) &&
                functionTypes.has(child.type);
            visit(child, depth, callback);
        }
    }

    visit(root);
    return violations;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const patterns = process.argv.slice(2);
    if (!patterns.length) throw Error('No source files specified');
    const files = new Set();
    for (const pattern of patterns) {
        const matches = globSync(pattern);
        if (!matches.length) throw Error(`No files match ${pattern}`);
        for (const file of matches) files.add(file);
    }
    for (const file of files) {
        const source = readFileSync(file, 'utf8');
        for (const { line, depth } of findDeepLoops(
            source,
            file.endsWith('.cjs') ? 'script' : 'module',
        )) {
            console.error(`${file}:${line}: loop depth ${depth} exceeds 2`);
            process.exitCode = 1;
        }
    }
    if (!process.exitCode) console.log('Loop depth check passed.');
}
