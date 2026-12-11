const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const projectRoot = path.resolve(__dirname, '../..');
const { createMcpBridge } = require('../../mcp-bridge.cjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

(async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-mcp-test-'));
    const bridge = createMcpBridge(base);
    const client = new Client({ name: 'catfood-test', version: '1.0.0' });
    await client.connect(
        new StdioClientTransport({
            command: process.execPath,
            args: [path.join(projectRoot, 'mcp-server.cjs'), base],
        }),
    );
    try {
        const names = (await client.listTools()).tools.map((t) => t.name).sort();
        assert.deepEqual(names, ['documentation', 'editor_context', 'problems', 'propose_edit']);
        assert.equal(
            (await client.callTool({ name: 'editor_context', arguments: {} })).isError,
            true,
        );
        const active = {
            id: 'test-doc',
            name: 'hello.lua',
            language: 'lua',
            source: 'print("Hello World!")',
        };
        bridge.publish({
            enabled: true,
            active,
            shareDiagnostics: true,
            problems: [{ name: 'hello.lua', line: 1, col: 2, message: 'Example diagnostic' }],
        });
        const call = async (name, args = {}) => {
            const value = await client.callTool({ name, arguments: args });
            assert.equal(value.isError, undefined);
            return JSON.parse(value.content[0].text);
        };
        const hidden = await call('editor_context');
        assert.equal(hidden.active.source, undefined);
        assert.equal((await call('problems')).problems[0].message, 'Example diagnostic');
        assert.match((await call('documentation')).url, /^https:/);
        const contextPath = path.join(base, 'mcp-bridge', 'context.json');
        const malformed = JSON.parse(fs.readFileSync(contextPath, 'utf8'));
        malformed.active.source = active.source;
        malformed.active.revision = '0'.repeat(64);
        malformed.proposalsAllowed = true;
        fs.writeFileSync(contextPath, JSON.stringify(malformed));
        const sanitized = await call('editor_context');
        assert.equal(sanitized.sourceShared, false);
        assert.equal(sanitized.active.source, undefined);
        assert.equal(sanitized.proposalsEnabled, false);
        bridge.publish({ enabled: true, active, shareSource: true, allowProposals: true });
        const context = await call('editor_context');
        assert.equal(context.active.source, active.source);
        const proposed = await call('propose_edit', {
            documentId: active.id,
            revision: context.active.revision,
            text: 'print("Hello!")',
            summary: 'Change greeting',
        });
        assert.equal(bridge.proposal().text, 'print("Hello!")');
        assert.throws(
            () =>
                bridge.propose({
                    documentId: active.id,
                    revision: context.active.revision,
                    text: 'return 2',
                }),
            /already pending/,
        );
        assert.equal(bridge.proposal().id, proposed.id);
        assert.equal(bridge.proposal().text, 'print("Hello!")');
        assert.throws(() => bridge.propose(null), /Invalid proposal/);
        assert.throws(() => bridge.accept(null), /Invalid proposal/);
        assert.throws(
            () =>
                bridge.propose({
                    documentId: active.id,
                    revision: context.active.revision,
                    text: '\ud800',
                }),
            /Invalid proposed source/,
        );
        assert.throws(
            () => bridge.accept({ id: proposed.id, documentId: active.id, source: 'changed' }),
            /changed/,
        );
        assert.equal(
            bridge.accept({ id: proposed.id, documentId: active.id, source: active.source }).text,
            'print("Hello!")',
        );
        assert.equal(bridge.proposal(), null);
        const stale = await call('propose_edit', {
            documentId: active.id,
            revision: context.active.revision,
            text: 'print("New")',
            summary: 'Change greeting',
        });
        bridge.publish({
            enabled: true,
            active: { ...active, source: 'print("Updated")' },
            shareSource: true,
            allowProposals: true,
        });
        assert.throws(
            () => bridge.accept({ id: stale.id, documentId: active.id, source: active.source }),
            /changed/,
        );
        bridge.dismiss(stale.id);
        assert.throws(
            () =>
                bridge.publish({
                    enabled: true,
                    active: { ...active, source: '\u0000'.repeat(150000) },
                    shareSource: true,
                }),
            /too large/,
        );
        assert.equal(
            (await client.callTool({ name: 'editor_context', arguments: {} })).isError,
            true,
        );
        bridge.clear();
        assert.equal(
            (await client.callTool({ name: 'editor_context', arguments: {} })).isError,
            true,
        );
    } finally {
        await client.close();
    }
    console.log('MCP bridge tests passed');
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
