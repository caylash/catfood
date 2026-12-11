import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { memoryGuard, profilingPanel } from '../../src/script-profiling.mjs';
const { parseProfiles, profilesPacket, startPacket } = createRequire(import.meta.url)(
    '../../managed-protocol.cjs',
);
const parts = [];
const uint = (value) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(value);
    parts.push(b);
};
const double = (value) => {
    const b = Buffer.alloc(8);
    b.writeDoubleLE(value);
    parts.push(b);
};
uint(1);
uint(7);
uint(1024);
uint(2048);
uint(8388608);
uint(2);
uint(0);
double(3);
double(2);
parts.push(Buffer.from([1, 1, 1, 3]));
uint(5);
uint(2);
uint(0);
double(3);
double(2);
parts.push(Buffer.from([7]));
parts.push(Buffer.from('Catfood'));
const body = Buffer.concat(parts),
    parsed = parseProfiles({ ok: true, body }),
    profile = parsed.get(7);
assert.equal(profile.memoryBytes, 1024);
assert.equal(profile.callbacks[0].line, 5);
assert.equal(profile.callbacks[0].kind, 'every');
for (let i = 0; i < body.length; i++)
    assert.throws(() => parseProfiles({ ok: true, body: body.subarray(0, i) }));
for (const [offset, value, method = 'writeUInt32LE'] of [
    [0, 17],
    [4, 0],
    [8, 3000],
    [12, 9000000],
    [16, 1],
    [28, NaN, 'writeDoubleLE'],
    [36, 4, 'writeDoubleLE'],
    [44, 255, 'writeUInt8'],
    [56, 3],
]) {
    const bad = Buffer.from(body);
    bad[method](value, offset);
    assert.throws(() => parseProfiles({ ok: true, body: bad }));
}
assert.throws(() => parseProfiles({ ok: true, body: Buffer.concat([body, Buffer.from([0])]) }));
assert.throws(() => parseProfiles({ ok: false, body }));
assert.equal(profilesPacket()[4], 4);
for (const value of [4, 8, 16, 32, 64]) {
    const packet = startPacket(1, 'print(1)', {
        documentId: 'a',
        root: 'C:/workspace',
        memoryLimitMb: value,
    });
    assert.equal(packet[4], 5);
    assert.equal(packet.readUInt32LE(9), value);
    assert.equal(memoryGuard(value), value);
}
for (const value of [0, 3, 9, 65, '16', null, NaN]) {
    assert.equal(memoryGuard(value), 8);
    assert.throws(() =>
        startPacket(1, '', { documentId: 'a', root: 'C:/workspace', memoryLimitMb: value }),
    );
}
const expanded = [];
for (let id = 1; id <= 16; id++) {
    const prefix = Buffer.from(body.subarray(4, 47));
    prefix.writeUInt32LE(id, 0);
    prefix.writeUInt32LE(66, 16);
    prefix[42] = 33;
    expanded.push(prefix);
    for (let i = 0; i < 33; i++) {
        const row = Buffer.from(body.subarray(47, 77));
        row[29] = 80;
        expanded.push(row, Buffer.alloc(80, 97));
    }
}
const fullCount = Buffer.alloc(4);
fullCount.writeUInt32LE(16);
const full = Buffer.concat([fullCount, ...expanded]);
assert(full.length < 65536);
assert.equal(parseProfiles({ ok: true, body: full }).size, 16);
const record = { documentId: 'doc', name: '<img src=x>', state: 'running', profile };
const html = profilingPanel([record], 'doc', { canNavigate: true });
assert(html.includes('&lt;img src=x&gt;'));
assert(!html.includes('<img'));
assert(html.includes('data-profile-line="5"'));
assert(html.includes('1.50 ms'));
assert(!profilingPanel([record], 'doc', { canNavigate: false }).includes('data-profile-line='));
assert(profilingPanel([], null, { attached: true, apiVersion: 62 }).includes('Reload'));
assert(profilingPanel([], null).includes('Run a script'));
console.log(
    'Profile framing validation, memory guard settings, escaping and source navigation passed',
);
