const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const projectRoot = path.resolve(__dirname, '../..');
const {
    parseForgeSnapshot,
    validateForgeSnapshot,
    MAX_BYTES,
} = require('../../forge-snapshot.cjs');
const fixture = fs.readFileSync(
    path.join(projectRoot, 'tests/editor/fixtures/forge-snapshot.json'),
    'utf8',
);
const parsed = parseForgeSnapshot(fixture);
assert.equal(parsed.player.name, 'ExamplePlayer');
assert.equal(parsed.world.biome, 'Plains');
assert.equal(parsed.inventory[0].count, 64);
const extra = JSON.parse(fixture);
extra.server_address = 'ignored';
assert(!('server_address' in validateForgeSnapshot(extra)));
const duplicates = JSON.parse(fixture);
duplicates.inventory.push(duplicates.inventory[0]);
assert.throws(() => validateForgeSnapshot(duplicates), /duplicate/);
const sparse = JSON.parse(fixture);
sparse.inventory = new Array(1);
assert.throws(() => validateForgeSnapshot(sparse), /inventory item/);
const wrong = JSON.parse(fixture);
wrong.player.position.x = '12';
assert.throws(() => validateForgeSnapshot(wrong), /position.x/);
const badName = JSON.parse(fixture);
badName.player.name = '\ud800';
assert.throws(() => validateForgeSnapshot(badName), /player name/);
assert.throws(() => parseForgeSnapshot('{}'), /schema/);
assert.throws(() => parseForgeSnapshot('{invalid'), /malformed/);
assert.throws(() => parseForgeSnapshot(' '.repeat(MAX_BYTES + 1)), /256 KiB/);
console.log('Forge snapshot validation passed');
