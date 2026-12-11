const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { validateForgeSnapshot } = require('./forge-snapshot.cjs');

const MAX_SOURCE_BYTES = 256 * 1024;
const MAX_SOURCE_LINE = MAX_SOURCE_BYTES + 1;
const MAX_OUTPUT_BYTES = 256 * 1024;
const MAX_BREAKPOINTS = 1000;
const MAX_LOCALS = 64;
const MAX_STDERR_CHARS = 4096;
const DEFAULT_TIMEOUT_MS = 5000;
const validSourceLine = (line) => Number.isSafeInteger(line) && line > 0 && line <= MAX_SOURCE_LINE;

function parseDebugEvent(line) {
    if (typeof line !== 'string' || Buffer.byteLength(line) > MAX_OUTPUT_BYTES) {
        throw Error('Invalid debugger response');
    }
    let event;
    try {
        event = JSON.parse(line);
    } catch {
        throw Error('Invalid debugger response');
    }
    if (!event || typeof event !== 'object' || Array.isArray(event))
        throw Error('Invalid debugger response');

    switch (event.type) {
        case 'paused': {
            if (
                !validSourceLine(event.line) ||
                !Array.isArray(event.locals) ||
                event.locals.length > MAX_LOCALS ||
                !event.locals.every(
                    (entry) =>
                        entry && typeof entry.name === 'string' && typeof entry.value === 'string',
                )
            ) {
                throw Error('Invalid pause event');
            }
            return {
                type: 'paused',
                line: event.line,
                locals: event.locals.map(({ name, value }) => ({ name, value })),
            };
        }
        case 'output':
        case 'error':
            if (typeof event.message === 'string')
                return { type: event.type, message: event.message };
            break;
        case 'finished':
            return { type: 'finished' };
    }
    throw Error('Invalid debugger response');
}

function sandboxEnvironment(source = process.env) {
    const env = {};
    for (const name of [
        'SystemRoot',
        'WINDIR',
        'SystemDrive',
        'USERPROFILE',
        'LOCALAPPDATA',
        'APPDATA',
        'TEMP',
        'TMP',
    ]) {
        if (source[name]) env[name] = source[name];
    }
    return env;
}

function hasLauncher(launcher) {
    if (process.platform !== 'win32' || typeof launcher !== 'string' || !path.isAbsolute(launcher))
        return false;
    try {
        return fs.lstatSync(launcher).isFile();
    } catch {
        return false;
    }
}

function stageLocalDebugger({ executable, driver, bootstrap }) {
    const root = path.resolve(os.tmpdir());
    const directory = fs.mkdtempSync(path.join(root, 'catfood-local-'));
    function cleanup() {
        if (
            path.dirname(directory) !== root ||
            !path.basename(directory).startsWith('catfood-local-')
        )
            return;
        try {
            fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
        } catch (error) {
            console.error('Sandbox cleanup failed:', error.message);
        }
    }
    try {
        for (const [source, name] of [
            [executable, 'luajit.exe'],
            [driver, 'local-debugger.lua'],
            [bootstrap, 'bootstrap.lua'],
        ]) {
            fs.copyFileSync(source, path.join(directory, name), fs.constants.COPYFILE_EXCL);
        }
    } catch (error) {
        cleanup();
        throw error;
    }
    return { directory, cleanup };
}

function createLocalDebugger({
    executable,
    driver,
    bootstrap,
    launcher,
    send,
    timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
    let active = null;
    function finish(session, event) {
        if (active !== session) return;
        active = null;
        clearTimeout(session.timer);
        session.child.kill();
        send(event);
    }
    function arm(session) {
        clearTimeout(session.timer);
        session.timer = setTimeout(
            () => finish(session, { type: 'error', message: 'Debugger timed out' }),
            timeoutMs,
        );
    }
    function start(record) {
        if (active) return { ok: false, error: 'Debugger already active' };
        if (
            !record ||
            typeof record.source !== 'string' ||
            !record.source.isWellFormed() ||
            Buffer.byteLength(record.source) > MAX_SOURCE_BYTES ||
            !Array.isArray(record.breakpoints) ||
            record.breakpoints.length > MAX_BREAKPOINTS ||
            !record.breakpoints.every(validSourceLine)
        ) {
            return { ok: false, error: 'Invalid debug request' };
        }
        let snapshot;
        if (record.snapshot != null) {
            try {
                snapshot = validateForgeSnapshot(record.snapshot);
            } catch (error) {
                return { ok: false, error: error.message };
            }
        }
        if (!hasLauncher(launcher)) {
            return { ok: false, error: 'Sandbox unavailable' };
        }
        const env = sandboxEnvironment();
        let stage, child;
        try {
            stage = stageLocalDebugger({ executable, driver, bootstrap });
            child = spawn(launcher, [stage.directory], {
                windowsHide: true,
                shell: false,
                cwd: stage.directory,
                env,
                stdio: ['pipe', 'pipe', 'pipe'],
            });
        } catch (error) {
            stage?.cleanup();
            return { ok: false, error: 'Sandbox launch failed' };
        }
        child.once('close', stage.cleanup);
        const session = { child, paused: false, bytes: 0, stderr: '', timer: null };
        active = session;
        child.on('error', (error) =>
            finish(session, {
                type: 'error',
                message: `LuaJIT start failed: ${error.message}`,
            }),
        );
        child.stdin.on('error', () => {
            finish(session, { type: 'error', message: 'Debugger pipe closed' });
        });
        child.stdout.on('data', (data) => {
            session.bytes += data.length;
            if (session.bytes > MAX_OUTPUT_BYTES)
                finish(session, { type: 'error', message: 'Debug output limit exceeded' });
        });
        child.stderr.on('data', (data) => {
            if (session.stderr.length < MAX_STDERR_CHARS)
                session.stderr += data
                    .toString()
                    .slice(0, MAX_STDERR_CHARS - session.stderr.length);
        });
        const reader = createInterface({ input: child.stdout });
        reader.on('line', (line) => {
            if (active !== session) return;
            let event;
            try {
                event = parseDebugEvent(line);
            } catch (error) {
                finish(session, { type: 'error', message: error.message });
                return;
            }
            if (event.type === 'paused') {
                session.paused = true;
                clearTimeout(session.timer);
                send(event);
            } else if (event.type === 'output') send(event);
            else finish(session, event);
        });
        child.on('close', (code) =>
            finish(session, {
                type: 'error',
                message: session.stderr.includes('not enough memory')
                    ? 'Debugger memory limit exceeded'
                    : session.stderr.trim() || `Debugger exited (${code})`,
            }),
        );
        arm(session);
        child.stdin.write(
            JSON.stringify({ source: record.source, breakpoints: record.breakpoints, snapshot }) +
                '\n',
        );
        return { ok: true };
    }
    function command(action) {
        if (!active || !active.paused || !['step', 'next', 'continue'].includes(action))
            return { ok: false, error: 'Debugger not paused' };
        active.paused = false;
        arm(active);
        active.child.stdin.write(action + '\n');
        return { ok: true };
    }
    function stop() {
        if (active) finish(active, { type: 'stopped' });
        return { ok: true };
    }
    return { start, command, stop };
}
module.exports = { createLocalDebugger, stageLocalDebugger, sandboxEnvironment, parseDebugEvent };
