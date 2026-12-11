import assert from 'node:assert/strict';
import { formatLua, formatJson, renameLocal, findReferences } from '../../src/editor-tools.mjs';
const source =
    'local count=1\nif count>0 then\nprint(count) -- unchanged\nelseif count==0 then\nprint("count")\nelse\nprint(-1)\nend';
const formatted = formatLua(source, 2);
assert.equal(
    formatted,
    'local count = 1\nif count > 0 then\n  print(count) -- unchanged\nelseif count == 0 then\n  print("count")\nelse\n  print(-1)\nend',
);
assert.equal(formatLua(formatted, 2), formatted);
const long = 'local s=[=[hello\n  world]=]\n--[=[comment\n  body]=]\nprint(s)';
assert.equal(formatLua(long), 'local s = [=[hello\n  world]=]\n--[=[comment\n  body]=]\nprint(s)');
assert.equal(formatLua('local ='), null);
assert.equal(
    formatJson('{"name":"a, b","n":1e3,"n":2,"empty":[]}', 2),
    '{\n  "name": "a, b",\n  "n": 1e3,\n  "n": 2,\n  "empty": []\n}',
);
assert.equal(formatJson('{"bad":}'), null);
const code =
    'local value=1\nlocal function f(value) return value end\nfor value=value,2 do print(value) end\nlocal t={value=value}\nprint(value,t.value,"value") -- value';
const edits = renameLocal(code, code.indexOf('value'), 'amount').edits;
let renamed = code;
for (const {
    range: [start, end],
    text,
} of [...edits].sort((a, b) => b.range[0] - a.range[0]))
    renamed = renamed.slice(0, start) + text + renamed.slice(end);
assert.equal(
    renamed,
    'local amount=1\nlocal function f(value) return value end\nfor value=amount,2 do print(value) end\nlocal t={value=amount}\nprint(amount,t.value,"value") -- value',
);
assert(renameLocal(code, code.indexOf('value'), 'f').error);
assert(renameLocal(code, code.indexOf('value'), 'end').error);
assert.equal(renameLocal('local _ENV={}', 6, 'env').edits.length, 1);
assert(renameLocal('print(global)', 6, 'other').error);
const refs = findReferences(code, code.indexOf('value'));
assert.equal(refs.name, 'value');
assert.equal(refs.ranges.length, 4);
assert.equal(refs.ranges.filter((r) => r.declaration).length, 1);
const globalCode =
    'function greet() end; greet(); do local greet=1; print(greet) end; greet() -- greet';
assert.equal(findReferences(globalCode, globalCode.indexOf('greet')).ranges.length, 3);
const envCode = 'print(1); do local _ENV={}; print(2) end; print(3)';
assert.equal(findReferences(envCode, 0).ranges.length, 3);
assert.equal(findReferences(envCode, envCode.indexOf('print(2)')).ranges.length, 3);
const jump = 'local count=1\ngoto done\n::done::\nprint(count)';
assert.notEqual(formatLua(jump), null);
assert.equal(findReferences(jump, jump.indexOf('count')).ranges.length, 2);
assert(findReferences('local =', 0).error);
console.log('Editor tools tests passed');
