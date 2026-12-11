import assert from 'node:assert/strict';
import { luaErrorLine } from '../../src/runtime-output.mjs';

assert.equal(luaErrorLine('[string "Catfood"]:12: expected expression'), 12);
assert.equal(luaErrorLine('\t[string "Catfood"]:2: in function'), 2);
assert.equal(luaErrorLine('Catfood:4: runtime error'), 4);
for (const value of [
    'normal output',
    'another.lua:4: error',
    '[string "Catfood"]:0: error',
    '[string "Catfood"]:99999999999999999: error',
])
    assert.equal(luaErrorLine(value), null);
console.log('Runtime error location tests passed');
