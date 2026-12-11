import assert from 'node:assert/strict';
import {
    parseColorLiteral,
    formatColorLiteral,
    scanColorLiterals,
} from '../../src/color-literals.mjs';
assert.deepEqual(parseColorLiteral('#F00'), { red: 1, green: 0, blue: 0, alpha: 1 });
assert.deepEqual(parseColorLiteral('#00f8'), { red: 0, green: 0, blue: 1, alpha: 136 / 255 });
assert.deepEqual(parseColorLiteral('0x80FF0000'), { red: 1, green: 0, blue: 0, alpha: 128 / 255 });
assert.equal(parseColorLiteral('#12ABC'), null);
assert.equal(parseColorLiteral(null), null);
const blue = { red: 0, green: 0, blue: 1, alpha: 1 },
    translucent = { ...blue, alpha: 0.5 };
assert.equal(formatColorLiteral('#F00', blue), '#00F');
assert.equal(formatColorLiteral('#f00', translucent), '#0000ff80');
assert.equal(formatColorLiteral('0xFF0000', translucent), '0x800000FF');
assert.equal(formatColorLiteral('0x80FF0000', blue), '0xFF0000FF');
assert.equal(formatColorLiteral('#fff', { ...blue, alpha: NaN }), null);
const lua =
    'local a = "#ff0000"; local b = 0x80FF0000; local c = 0x1234567; local d = "#bad extra"\n-- "#123" 0x123456\nlocal e = 0xABCDEF.1\nlocal f = [[0x123456]]\nlocal g = "#1234"';
assert.deepEqual(
    scanColorLiterals(lua, 'lua').map((c) => lua.slice(c.start, c.end)),
    ['#ff0000', '0x80FF0000', '#1234'],
);
const json =
    '{"#f00":"key", "color":"#AABBCC", "colors":["#abc","#deadbeef"], "message":"prefix #fff"}';
assert.deepEqual(
    scanColorLiterals(json, 'json').map((c) => json.slice(c.start, c.end)),
    ['#AABBCC', '#abc', '#deadbeef'],
);
assert.equal(scanColorLiterals('{"#abc"\n : "#def"}', 'json').length, 1);
assert.equal(scanColorLiterals(JSON.stringify(Array(1200).fill('#abc')), 'json').length, 1000);
assert.equal(
    scanColorLiterals('local colors = {' + Array(1200).fill('"#abc"').join(',') + '}', 'lua')
        .length,
    1000,
);
console.log('Color literal tests passed');
