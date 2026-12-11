const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const path = require('node:path');
const { createMcpBridge, MAX_SOURCE } = require('./mcp-bridge.cjs');

const base = process.argv[2] || path.join(process.env.APPDATA || '', 'Catfood');
const bridge = createMcpBridge(base);
const server = new McpServer({ name: 'catfood-editor', version: '1.0.0' });
const result = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });
const safe = (callback) => async (args) => {
    try {
        return result(callback(args));
    } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
};
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
server.registerTool(
    'editor_context',
    {
        description:
            'Read the current Catfood editor document metadata and source only if the user explicitly shares it. No game or runtime access.',
        annotations: readOnly,
        inputSchema: {},
    },
    safe(() => {
        const context = bridge.context();
        return {
            active: context.active,
            sourceShared: context.sharesSource,
            proposalsEnabled: context.proposalsAllowed,
        };
    }),
);
server.registerTool(
    'problems',
    {
        description:
            'Read the current Lua and JSON static syntax diagnostics, if the user shares them.',
        annotations: readOnly,
        inputSchema: {},
    },
    safe(() => {
        const context = bridge.context();
        if (!context.sharesDiagnostics) throw Error('Diagnostics sharing is disabled in Catfood');
        return { problems: context.problems };
    }),
);
server.registerTool(
    'documentation',
    {
        description: 'Get the Catfood documentation link and its publication status.',
        annotations: readOnly,
        inputSchema: {},
    },
    safe(() => ({
        url: bridge.context().documentation,
        status: 'GitBook preview; documentation is not yet published.',
    })),
);
server.registerTool(
    'propose_edit',
    {
        description:
            'Queue proposed replacement text for the currently shared editor document, for explicit review and approval by the user in Catfood. This does not modify or execute a script.',
        annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
        inputSchema: {
            documentId: z.string().max(110),
            revision: z.string().regex(/^[a-f0-9]{64}$/),
            text: z.string().max(MAX_SOURCE),
            summary: z.string().max(300),
        },
    },
    safe((args) => bridge.propose(args)),
);
server.connect(new StdioServerTransport()).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
