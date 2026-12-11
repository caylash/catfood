const fs = require('node:fs');
const path = require('node:path');
const { readBoundedFile, atomicWriteFile } = require('./workspace.cjs');
const { randomUUID, createHash } = require('node:crypto');

const MAX_SOURCE = 256 * 1024;
const MAX_CONTEXT = 512 * 1024;
const TTL_MS = 20000;
const MAX_DOCUMENT_NAME = 140;
const MAX_DIAGNOSTICS = 100;
const MAX_DIAGNOSTIC_CHARS = 500;
const MAX_SUMMARY_CHARS = 300;
const MAX_POSITION = 1_000_000;
const DOCS_URL = 'https://catfood.gitbook.io/catfood-docs';
const hash = (text) => createHash('sha256').update(text).digest('hex');
const validId = (value) => typeof value === 'string' && /^[A-Za-z0-9-]{1,110}$/.test(value);
const boundedText = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '');
const validRevision = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const validProposalId = (value) =>
    typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const validSource = (value) =>
    typeof value === 'string' && value.isWellFormed() && Buffer.byteLength(value) <= MAX_SOURCE;
const matchesRevision = (source, revision) =>
    validSource(source) && validRevision(revision) && hash(source) === revision;
const canReview = (context, documentId, revision) =>
    Boolean(
        context.proposalsAllowed &&
            context.active &&
            context.active.id === documentId &&
            context.active.revision === revision,
    );
const boundedPosition = (value) =>
    typeof value === 'number' && Number.isFinite(value)
        ? Math.max(1, Math.min(MAX_POSITION, Math.trunc(value)))
        : 1;
const diagnostics = (problems) =>
    Array.isArray(problems)
        ? problems.slice(0, MAX_DIAGNOSTICS).map((p) => ({
              document: boundedText(p?.document ?? p?.name, MAX_DOCUMENT_NAME),
              line: boundedPosition(p?.line),
              column: boundedPosition(p?.column ?? p?.col),
              message: boundedText(p?.message, MAX_DIAGNOSTIC_CHARS),
          }))
        : [];

function documentMetadata(raw) {
    return raw && validId(raw.id) && ['lua', 'json'].includes(raw.language)
        ? {
              id: raw.id,
              name: boundedText(raw.name, MAX_DOCUMENT_NAME),
              language: raw.language,
              dirty: raw.dirty === true,
          }
        : null;
}

function createMcpBridge(base) {
    const root = path.join(base, 'mcp-bridge');
    const contextFile = path.join(root, 'context.json');
    const proposalFile = path.join(root, 'proposal.json');
    function checkDirectory(create = false) {
        if (create) fs.mkdirSync(root, { recursive: true, mode: 0o700 });
        if (!fs.existsSync(root)) return false;
        const stat = fs.lstatSync(root);
        if (!stat.isDirectory() || stat.isSymbolicLink())
            throw Error('MCP bridge directory is unavailable');
        return true;
    }
    function read(file, max) {
        if (!checkDirectory() || !fs.existsSync(file)) return null;
        const buffer = readBoundedFile(file, max, 'MCP bridge data');
        return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
    }
    function remove(file) {
        if (!checkDirectory() || !fs.existsSync(file)) return;
        const stat = fs.lstatSync(file);
        if (stat.isSymbolicLink() || !stat.isFile()) throw Error('MCP bridge file is unavailable');
        fs.unlinkSync(file);
    }
    function encodeRecord(value, label) {
        const data = JSON.stringify(value);
        if (Buffer.byteLength(data) > MAX_CONTEXT) throw Error(`${label} too large`);
        return data;
    }
    function writeContext(value) {
        checkDirectory(true);
        atomicWriteFile(contextFile, encodeRecord(value, 'MCP bridge data'));
    }
    function clear() {
        remove(contextFile);
        remove(proposalFile);
    }
    function publish(input) {
        if (input?.enabled !== true) {
            clear();
            return { enabled: false };
        }
        const raw = input.active;
        const active = documentMetadata(raw);
        const sharesSource = Boolean(
            active && input.shareSource === true && validSource(raw.source),
        );
        if (sharesSource) {
            active.source = raw.source;
            active.revision = hash(raw.source);
        }
        const sharesDiagnostics = input.shareDiagnostics === true;
        const problems = sharesDiagnostics ? diagnostics(input.problems) : [];
        const proposalsAllowed = sharesSource && input.allowProposals === true;
        const context = {
            enabled: true,
            updatedAt: Date.now(),
            active,
            sharesSource,
            sharesDiagnostics,
            proposalsAllowed,
            problems,
            documentation: DOCS_URL,
        };
        try {
            writeContext(context);
        } catch (error) {
            try {
                clear();
            } catch (cleanupError) {
                throw new AggregateError([error, cleanupError], 'MCP refresh failed');
            }
            throw error;
        }
        if (!proposalsAllowed) remove(proposalFile);
        return {
            enabled: true,
            active: active ? { id: active.id, revision: active.revision } : null,
        };
    }
    function context() {
        const value = read(contextFile, MAX_CONTEXT);
        if (
            !value ||
            value.enabled !== true ||
            !Number.isFinite(value.updatedAt) ||
            Math.abs(Date.now() - value.updatedAt) > TTL_MS
        )
            throw Error('MCP bridge offline. Enable it in Settings.');
        const active = documentMetadata(value.active);
        const sharesSource =
            value.sharesSource === true &&
            active !== null &&
            matchesRevision(value.active.source, value.active.revision);
        if (sharesSource) {
            active.source = value.active.source;
            active.revision = value.active.revision;
        }
        const sharesDiagnostics = value.sharesDiagnostics === true;
        return {
            enabled: true,
            updatedAt: value.updatedAt,
            active,
            sharesSource,
            sharesDiagnostics,
            proposalsAllowed: sharesSource && value.proposalsAllowed === true,
            problems: sharesDiagnostics ? diagnostics(value.problems) : [],
            documentation: DOCS_URL,
        };
    }
    function proposal() {
        const value = read(proposalFile, MAX_CONTEXT);
        if (!value) return null;
        if (
            !validId(value.documentId) ||
            !validProposalId(value.id) ||
            !validRevision(value.revision) ||
            !validSource(value.text)
        )
            throw Error('Invalid proposed edit');
        return {
            id: value.id,
            documentId: value.documentId,
            documentName: boundedText(value.documentName, MAX_DOCUMENT_NAME),
            revision: value.revision,
            text: value.text,
            summary: boundedText(value.summary, MAX_SUMMARY_CHARS),
        };
    }
    function propose(input) {
        if (!input || typeof input !== 'object' || Array.isArray(input))
            throw Error('Invalid proposal');
        const { documentId, revision, text, summary } = input;
        const current = context();
        if (!canReview(current, documentId, revision))
            throw Error('Document changed or proposals disabled.');
        if (!validSource(text)) throw Error('Invalid proposed source or size limit exceeded');
        const value = {
            id: randomUUID(),
            documentId,
            documentName: current.active.name,
            revision,
            text,
            summary: boundedText(summary, MAX_SUMMARY_CHARS),
        };
        checkDirectory();
        const data = encodeRecord(value, 'Proposed edit');
        try {
            atomicWriteFile(proposalFile, data, { replace: false });
        } catch (error) {
            if (error.code === 'EEXIST') throw Error('Edit already pending review.');
            throw error;
        }
        return {
            id: value.id,
            status: 'Pending review.',
        };
    }
    function dismiss(id) {
        const value = proposal();
        if (!value || value.id !== id) throw Error('Proposal unavailable');
        remove(proposalFile);
    }
    function accept(input) {
        if (!input || typeof input !== 'object' || Array.isArray(input))
            throw Error('Invalid proposal');
        const { id, documentId, source } = input;
        const current = context(),
            value = proposal();
        if (
            !value ||
            value.id !== id ||
            value.documentId !== documentId ||
            !canReview(current, documentId, value.revision) ||
            !matchesRevision(source, value.revision)
        )
            throw Error('Document changed or proposals disabled.');
        dismiss(id);
        return value;
    }
    return { publish, context, proposal, propose, dismiss, accept, clear };
}
module.exports = { createMcpBridge, DOCS_URL, MAX_SOURCE };
