const { app, BrowserWindow, Menu, ipcMain, shell, dialog, clipboard } = require('electron');
const { createWorkspace, readBoundedFile } = require('./workspace.cjs');
const { createMcpBridge } = require('./mcp-bridge.cjs');
const { createRuntime } = require('./runtime.cjs');
const { createLocalDebugger } = require('./local-debugger.cjs');
const { parseForgeSnapshot, MAX_BYTES: SNAPSHOT_LIMIT } = require('./forge-snapshot.cjs');
const path = require('node:path');
const appRoot = path.resolve(__dirname, '..');
const { createEditorIpcPolicy } = require('./editor-ipc-policy.cjs');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const smoke = process.argv.includes('--smoke-test');
const DOCS_URL = 'https://catfood.gitbook.io/catfood-docs';
const MAX_IMPORT_BATCH_BYTES = 16 * 1024 * 1024;
function lockRendererNavigation(contents) {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (event) => event.preventDefault());
    contents.on('will-frame-navigate', (event) => event.preventDefault());
    contents.on('will-attach-webview', (event) => event.preventDefault());
}
app.setName('Catfood');
if (smoke)
    app.setPath('userData', fs.mkdtempSync(path.join(app.getPath('temp'), 'catfood-ui-smoke-')));
const ownsInstance = smoke || app.requestSingleInstanceLock();
let appWindow = null;
if (!ownsInstance) app.quit();
app.on('second-instance', () => {
    if (appWindow && !appWindow.isDestroyed()) {
        if (appWindow.isMinimized()) appWindow.restore();
        appWindow.focus();
    }
});

if (ownsInstance)
    app.whenReady().then(() => {
        Menu.setApplicationMenu(null);
        const splash = smoke
            ? null
            : new BrowserWindow({
                  width: 400,
                  height: 240,
                  center: true,
                  show: false,
                  frame: false,
                  resizable: false,
                  skipTaskbar: true,
                  backgroundColor: '#181818',
                  icon: path.join(appRoot, 'assets', 'catfood-tin.ico'),
                  webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
              });
        let splashLoaded;
        if (splash) {
            lockRendererNavigation(splash.webContents);
            splash.once('ready-to-show', () => {
                if (!splash.isDestroyed()) splash.show();
            });
            splashLoaded = splash
                .loadFile(path.join(appRoot, 'splash.html'), {
                    query: { version: app.getVersion() },
                })
                .catch((error) => {
                    console.error('Could not load splash:', error.message);
                    if (!splash.isDestroyed()) splash.destroy();
                });
        }
        const window = new BrowserWindow({
            width: 1260,
            height: 820,
            minWidth: 940,
            minHeight: 640,
            show: false,
            backgroundColor: '#181818',
            title: 'Catfood',
            icon: path.join(appRoot, 'assets', 'catfood-tin.ico'),
            frame: false,
            titleBarStyle: 'hidden',
            titleBarOverlay: false,
            webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                backgroundThrottling: !smoke,
                preload: path.join(__dirname, 'preload.cjs'),
            },
        });
        const { authorized, allowPermission } = createEditorIpcPolicy(
            window,
            path.join(appRoot, 'dist', 'index.html'),
        );
        appWindow = window;
        window.once('closed', () => {
            if (splash && !splash.isDestroyed()) splash.destroy();
        });
        const workspace = createWorkspace(app.getPath('userData'));
        const runtime = createRuntime({ app, dialog, window, smoke });
        const mcpBridge = createMcpBridge(app.getPath('userData'));
        try {
            mcpBridge.clear();
        } catch (error) {
            console.error('MCP bridge cleanup:', error.message);
        }
        window.on('closed', () => {
            try {
                mcpBridge.clear();
            } catch (error) {
                console.error('MCP bridge cleanup:', error.message);
            }
        });
        const configWorkspace = createWorkspace(app.getPath('userData'), {
            directory: 'configs',
            manifestName: 'config-files.json',
        });
        const handleSource = (reveal) => (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized workspace request' };
            try {
                const file = reveal ? workspace.reveal(record) : workspace.save(record);
                if (reveal && !smoke) shell.showItemInFolder(file);
                return { ok: true };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        };
        ipcMain.handle('catfood:save-source', handleSource(false));
        ipcMain.handle('catfood:reveal-source', handleSource(true));
        ipcMain.handle('catfood:move-folder', (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized workspace request' };
            try {
                workspace.moveFolder(record?.from, record?.to);
                return { ok: true };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:save-as', async (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized workspace request' };
            try {
                if (
                    !record ||
                    typeof record.id !== 'string' ||
                    !/^[a-zA-Z0-9-]{1,100}$/.test(record.id) ||
                    typeof record.content !== 'string' ||
                    Buffer.byteLength(record.content) > 2 * 1024 * 1024 ||
                    !Array.isArray(record.parts) ||
                    !record.parts.length ||
                    record.parts.length > 18 ||
                    !record.parts.every(
                        (part) =>
                            typeof part === 'string' &&
                            /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,94}$/.test(part) &&
                            !/[ .]$/.test(part),
                    )
                )
                    throw Error('Invalid workspace file');
                const root = path.join(app.getPath('userData'), 'scripts');
                const extension = /\.json$/i.test(record.parts.at(-1)) ? 'json' : 'lua';
                const defaultName = record.temporary
                    ? extension === 'json'
                        ? 'data.json'
                        : 'script.lua'
                    : record.parts.at(-1);
                const defaultPath = workspace.prepareSavePath([
                    ...record.parts.slice(0, -1),
                    defaultName,
                ]);
                const filters = [
                    { name: 'Lua files', extensions: ['lua'] },
                    { name: 'JSON files', extensions: ['json'] },
                ];
                if (extension === 'json') filters.reverse();
                const selected = smoke
                    ? {
                          canceled: false,
                          filePath: record.firstSave
                              ? path.join(
                                    path.dirname(defaultPath),
                                    extension === 'json' ? 'sample.json' : 'test-draft.lua',
                                )
                              : path.join(
                                    root,
                                    'Save As Test',
                                    'native-save-' + record.id.slice(-8) + '.' + extension,
                                ),
                      }
                    : await dialog.showSaveDialog(window, {
                          title: record.firstSave ? 'Save new file' : 'Save As',
                          defaultPath,
                          filters,
                      });
                if (selected.canceled || !selected.filePath) return { ok: true, cancelled: true };
                let destination = path.resolve(selected.filePath);
                if (!path.extname(destination)) destination += '.' + extension;
                if (!/\.(?:lua|json)$/i.test(destination))
                    throw Error('Choose a Lua or JSON filename');
                const relative = path.relative(root, destination);
                const inside =
                    relative &&
                    relative !== '..' &&
                    !relative.startsWith('..' + path.sep) &&
                    !path.isAbsolute(relative);
                if (inside) {
                    const parts = relative.split(path.sep);
                    const sameFile =
                        !record.temporary &&
                        parts.join('/').toLowerCase() === record.parts.join('/').toLowerCase();
                    const id = record.temporary || sameFile ? record.id : 'script-' + randomUUID();
                    workspace.save({ id, parts, content: record.content });
                    return { ok: true, kind: 'workspace', id, parts };
                }
                // Exports require explicit selection and must never overwrite.
                fs.writeFileSync(destination, record.content, { flag: 'wx' });
                return { ok: true, kind: 'export', filePath: destination };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        const handleConfig = (reveal) => (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized workspace request' };
            try {
                if (
                    !record ||
                    typeof record.scriptId !== 'string' ||
                    !/^[a-zA-Z0-9-]{1,100}$/.test(record.scriptId) ||
                    typeof record.content !== 'string' ||
                    Buffer.byteLength(record.content) > 2 * 1024 * 1024
                )
                    throw Error('Invalid configuration');
                const value = JSON.parse(record.content);
                if (!value || typeof value !== 'object' || Array.isArray(value))
                    throw Error('Configuration must be a JSON object');
                const config = {
                    id: record.scriptId,
                    parts: [record.scriptId, 'config.json'],
                    content: record.content,
                };
                const file = reveal ? configWorkspace.reveal(config) : configWorkspace.save(config);
                if (reveal && !smoke) shell.showItemInFolder(file);
                return { ok: true };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        };
        ipcMain.handle('catfood:save-config', handleConfig(false));
        ipcMain.handle('catfood:reveal-config', handleConfig(true));
        const debuggerRoot = app.isPackaged
            ? path.join(process.resourcesPath, 'local-debugger')
            : appRoot;
        const standaloneWorker = path.join(appRoot, 'output/standalone-luajit/luajit.exe');
        const localLuaExecutable = app.isPackaged
            ? path.join(debuggerRoot, 'luajit.exe')
            : process.env.CATFOOD_LOCAL_LUAJIT ||
              (fs.existsSync(standaloneWorker)
                  ? standaloneWorker
                  : path.join(appRoot, 'native/payload/build/luajit/src/luajit.exe'));
        const localSandboxLauncher = app.isPackaged
            ? path.join(debuggerRoot, 'catfood-local-sandbox.exe')
            : path.join(appRoot, 'local-sandbox/build/Release/catfood-local-sandbox.exe');
        const localDebugger = createLocalDebugger({
            executable: localLuaExecutable,
            launcher: localSandboxLauncher,
            driver: path.join(debuggerRoot, 'local-debugger.lua'),
            bootstrap: app.isPackaged
                ? path.join(debuggerRoot, 'bootstrap.lua')
                : path.join(appRoot, 'native/payload/bootstrap.lua'),
            send: (record) => {
                if (!window.isDestroyed() && !window.webContents.isDestroyed())
                    window.webContents.send('catfood:local-debug-event', record);
            },
        });
        window.on('closed', () => localDebugger.stop());
        ipcMain.handle('catfood:local-debug-snapshot-load', async (event) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                const selection = smoke
                    ? {
                          canceled: false,
                          filePaths: [
                              process.env.CATFOOD_SMOKE_SNAPSHOT ||
                                  path.join(appRoot, 'tests/editor/fixtures/forge-snapshot.json'),
                          ],
                      }
                    : await dialog.showOpenDialog(window, {
                          title: 'Load a Minecraft snapshot',
                          properties: ['openFile'],
                          filters: [{ name: 'Catfood snapshot', extensions: ['json'] }],
                      });
                if (selection.canceled || !selection.filePaths.length)
                    return { ok: false, cancelled: true };
                const bytes = readBoundedFile(selection.filePaths[0], SNAPSHOT_LIMIT, 'Snapshot');
                const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
                return { ok: true, snapshot: parseForgeSnapshot(text) };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:local-debug-start', (event, record) =>
            authorized(event)
                ? localDebugger.start(record)
                : { ok: false, error: 'Unauthorized request' },
        );
        ipcMain.handle('catfood:local-debug-command', (event, action) =>
            authorized(event)
                ? localDebugger.command(action)
                : { ok: false, error: 'Unauthorized request' },
        );
        ipcMain.handle('catfood:local-debug-stop', (event) =>
            authorized(event) ? localDebugger.stop() : { ok: false, error: 'Unauthorized request' },
        );
        ipcMain.handle('catfood:runtime-status', (event) =>
            authorized(event) ? runtime.status() : { attached: false },
        );
        ipcMain.handle('catfood:attach', async (event) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                return await runtime.attach();
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:execute', async (event, source) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                return await runtime.execute(source);
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:start-script', async (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                return await runtime.start(record);
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:reload-runtime', async (event) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                return await runtime.reload();
            } catch (error) {
                return { ok: false, error: error.message, scriptEvents: error.scriptEvents };
            }
        });
        ipcMain.handle('catfood:stop-script', async (event, documentId) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                return documentId === null
                    ? await runtime.stopAll()
                    : await runtime.stop(documentId);
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        let pollingScripts = false,
            pollError = false;
        const scriptPoll = setInterval(async () => {
            if (pollingScripts || !runtime.hasManagedScripts() || window.isDestroyed()) return;
            pollingScripts = true;
            try {
                const events = await runtime.poll();
                pollError = false;
                if (events.length && !window.isDestroyed())
                    window.webContents.send('catfood:script-updates', { events });
            } catch (error) {
                if (!pollError && !window.isDestroyed())
                    window.webContents.send('catfood:script-updates', { error: error.message });
                pollError = true;
            } finally {
                pollingScripts = false;
            }
        }, 250);
        let closingScripts = false;
        window.on('close', (event) => {
            if (runtime.isReloading()) {
                event.preventDefault();
                runtime
                    .waitForReload()
                    .catch(() => {})
                    .finally(() => {
                        if (!window.isDestroyed()) window.close();
                    });
                return;
            }
            if (closingScripts || !runtime.hasManagedScripts()) return;
            event.preventDefault();
            closingScripts = true;
            Promise.race([
                runtime
                    .stopAll()
                    .catch((error) => console.error('Script shutdown:', error.message)),
                new Promise((resolve) => setTimeout(resolve, 1500)),
            ]).finally(() => {
                if (!window.isDestroyed()) window.close();
            });
        });
        window.once('closed', () => clearInterval(scriptPoll));
        const validFolderParts = (parts) =>
            Array.isArray(parts) &&
            parts.length <= 17 &&
            parts.every(
                (part) =>
                    typeof part === 'string' &&
                    /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,94}$/.test(part) &&
                    !/[ .]$/.test(part),
            );
        const importFiles = (files, folders) => {
            if (!Array.isArray(files) || files.length > 30 || !validFolderParts(folders))
                throw Error('Select up to 30 Lua or JSON files at a time');
            const imported = [],
                errors = [];
            let remainingBytes = MAX_IMPORT_BATCH_BYTES;
            for (const file of files) {
                try {
                    if (remainingBytes === 0) throw Error('Import limit reached (16 MiB)');
                    const result = workspace.importFile(
                        file,
                        folders,
                        Math.min(2 * 1024 * 1024, remainingBytes),
                    );
                    remainingBytes -= Buffer.byteLength(result.content);
                    imported.push(result);
                } catch (error) {
                    errors.push({
                        name: typeof file === 'string' ? path.basename(file) : 'File',
                        error: error.message,
                    });
                }
            }
            return { ok: true, imported, errors };
        };
        ipcMain.handle('catfood:open-files', async (event, folders) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                if (!validFolderParts(folders)) throw Error('Invalid workspace folder');
                let selection;
                if (smoke) {
                    const fixture = path.join(app.getPath('userData'), 'import-fixture.lua');
                    fs.writeFileSync(fixture, 'print("Imported file")');
                    selection = { canceled: false, filePaths: [fixture] };
                } else {
                    selection = await dialog.showOpenDialog(window, {
                        title: 'Open Lua or JSON files',
                        defaultPath: path.join(app.getPath('userData'), 'scripts', ...folders),
                        properties: ['openFile', 'multiSelections'],
                        filters: [{ name: 'Lua and JSON files', extensions: ['lua', 'json'] }],
                    });
                }
                return selection.canceled
                    ? { ok: true, imported: [], errors: [] }
                    : importFiles(selection.filePaths, folders);
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:import-dropped', (event, data) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                return importFiles(data?.files, data?.folders);
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:duplicate-source', (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                if (!Array.isArray(record?.parts) || !record.parts.length)
                    throw Error('Invalid source file');
                const filename = record.parts.at(-1),
                    ext = path.extname(filename);
                const copy = workspace.createCopy(
                    record.parts.slice(0, -1),
                    filename.slice(0, -ext.length) + '-copy' + ext,
                    record.content,
                );
                return { ok: true, file: copy };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:inspect-files', (event, files) => {
            if (!authorized(event)) return { ok: false };
            try {
                if (!Array.isArray(files) || files.length > 250)
                    throw Error('Invalid file inspection request');
                const normal = files.filter((f) => !f.configFor),
                    configs = files.filter((f) => f.configFor);
                const observed = workspace.inspect(normal.map((f) => f.id));
                const configResults = configWorkspace.inspect(configs.map((f) => f.configFor));
                configs.forEach((f, i) => observed.push({ ...configResults[i], id: f.id }));
                return { ok: true, changes: observed };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:file-history', (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                const store = record?.configFor ? configWorkspace : workspace,
                    id = record?.configFor || record?.id;
                return { ok: true, versions: store.history(id) };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:history-version', (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                const store = record?.configFor ? configWorkspace : workspace,
                    id = record?.configFor || record?.id;
                return { ok: true, content: store.readVersion(id, record.key) };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:reload-file', async (event, record) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                if (
                    !record ||
                    typeof record.digest !== 'string' ||
                    !/^[a-f0-9]{64}$/.test(record.digest)
                )
                    throw Error('Invalid reload request');
                if (record.dirty && !smoke) {
                    const response = await dialog.showMessageBox(window, {
                        type: 'warning',
                        title: 'Reload file',
                        message: 'Discard unsaved changes and reload from disk?',
                        buttons: ['Cancel', 'Reload'],
                        defaultId: 0,
                        cancelId: 0,
                    });
                    if (response.response !== 1) return { ok: true, cancelled: true };
                }
                const store = record.configFor ? configWorkspace : workspace;
                return {
                    ok: true,
                    file: store.reload(record.configFor || record.id, record.digest),
                };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:delete-file', async (event, record) => {
            const id = record?.id;
            if (!authorized(event)) return { ok: false, error: 'Unauthorized request' };
            try {
                const file = workspace.inspect([id])[0];
                if (!file || file.state === 'unmanaged' || file.state === 'error')
                    throw Error(file?.error || 'Unmanaged file');
                if (file.state === 'modified') throw Error('Reload file before deleting');
                if (!smoke) {
                    const response = await dialog.showMessageBox(window, {
                        type: 'warning',
                        title: 'Delete file',
                        message: 'Move ' + file.parts.at(-1) + ' to the Recycle Bin?',
                        detail: record?.dirty
                            ? 'Unsaved changes will be discarded. The saved file is moved to the Recycle Bin.'
                            : 'This also closes its editor tab.',
                        buttons: ['Cancel', 'Delete'],
                        defaultId: 0,
                        cancelId: 0,
                    });
                    if (response.response !== 1) return { ok: true, cancelled: true };
                }
                await workspace.trash(id, async (filename) => {
                    if (smoke) {
                        const bin = path.join(app.getPath('userData'), 'recycle-test');
                        fs.mkdirSync(bin, { recursive: true });
                        fs.renameSync(
                            filename,
                            path.join(bin, randomUUID() + '-' + path.basename(filename)),
                        );
                    } else await shell.trashItem(filename);
                });
                return { ok: true };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:open-docs', async (event) => {
            if (!authorized(event)) return { ok: false };
            try {
                if (!smoke) await shell.openExternal(DOCS_URL);
                return { ok: true };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        const mcpHandler = (callback) => (event, data) => {
            if (!authorized(event)) return { ok: false, error: 'Unauthorized MCP bridge request' };
            try {
                return { ok: true, ...callback(data) };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        };
        ipcMain.handle('catfood:mcp-copy-config', (event) => {
            if (!authorized(event)) return { ok: false };
            const server = app.isPackaged
                ? {
                      command: process.execPath,
                      args: [path.join(__dirname, 'mcp-server.cjs'), app.getPath('userData')],
                      env: { ELECTRON_RUN_AS_NODE: '1' },
                  }
                : {
                      command: 'node',
                      args: [path.join(__dirname, 'mcp-server.cjs'), app.getPath('userData')],
                  };
            const config = { mcpServers: { catfood: server } };
            if (!smoke) clipboard.writeText(JSON.stringify(config, null, 2));
            return { ok: true };
        });
        ipcMain.handle(
            'catfood:mcp-sync',
            mcpHandler((data) => {
                const status = mcpBridge.publish(data);
                return { ...status, proposal: status.enabled ? mcpBridge.proposal() : null };
            }),
        );
        ipcMain.handle(
            'catfood:mcp-accept',
            mcpHandler((data) => ({ proposal: mcpBridge.accept(data) })),
        );
        ipcMain.handle(
            'catfood:mcp-dismiss',
            mcpHandler((id) => {
                mcpBridge.dismiss(id);
                return {};
            }),
        );
        ipcMain.handle('catfood:ui-scale', (event, percent) => {
            if (!authorized(event) || ![85, 90, 100, 110, 115, 125].includes(percent))
                return { ok: false };
            window.webContents.setZoomFactor(percent / 100);
            return { ok: true, percent };
        });
        ipcMain.handle('catfood:workspace-info', (event) =>
            authorized(event) ? { path: path.join(app.getPath('userData'), 'scripts') } : null,
        );
        ipcMain.handle('catfood:open-workspace', async (event) => {
            if (!authorized(event)) return { ok: false };
            try {
                const folder = path.join(app.getPath('userData'), 'scripts');
                const error = smoke ? '' : await shell.openPath(folder);
                return error ? { ok: false, error } : { ok: true };
            } catch (error) {
                return { ok: false, error: error.message };
            }
        });
        ipcMain.handle('catfood:window-state', (event) =>
            authorized(event) ? { maximized: window.isMaximized() } : null,
        );
        ipcMain.handle('catfood:window-action', (event, action) => {
            if (!authorized(event)) return { ok: false };
            if (action === 'minimize') window.minimize();
            else if (action === 'toggle-maximize') {
                if (window.isMaximized()) window.unmaximize();
                else window.maximize();
            } else if (action === 'close') window.close();
            else return { ok: false };
            return { ok: true };
        });
        const sendWindowState = () => {
            if (!window.isDestroyed())
                window.webContents.send('catfood:window-state-changed', {
                    maximized: window.isMaximized(),
                });
        };
        window.on('maximize', sendWindowState);
        window.on('unmaximize', sendWindowState);

        lockRendererNavigation(window.webContents);
        window.webContents.session.on('will-download', (event) => event.preventDefault());
        window.webContents.session.setPermissionCheckHandler(
            (contents, permission, _origin, details) =>
                allowPermission(contents, permission, details),
        );
        window.webContents.session.setPermissionRequestHandler(
            (contents, permission, callback, details) =>
                callback(allowPermission(contents, permission, details)),
        );
        if (!smoke) {
            let painted = false,
                styled = false,
                finishing = false;
            const showWhenReady = async () => {
                if (!painted || !styled || finishing || window.isDestroyed()) return;
                finishing = true;
                try {
                    await splashLoaded;
                    if (splash && !splash.isDestroyed()) {
                        if (!splash.isVisible()) splash.show();
                        const animate = await Promise.race([
                            splash.webContents.executeJavaScript('window.finishSplash()'),
                            new Promise((resolve) => setTimeout(() => resolve(false), 1500)),
                        ]);
                        if (animate) {
                            for (let step = 1; step <= 8 && !splash.isDestroyed(); step++) {
                                splash.setOpacity(1 - step / 8);
                                await new Promise((resolve) => setTimeout(resolve, 18));
                            }
                        }
                    }
                } catch (error) {
                    console.error('Could not finish splash:', error.message);
                }
                if (!window.isDestroyed()) window.show();
                if (splash && !splash.isDestroyed()) splash.destroy();
            };
            window.once('ready-to-show', () => {
                painted = true;
                showWhenReady();
            });
            window.webContents.once('did-finish-load', async () => {
                try {
                    await window.webContents.executeJavaScript(
                        `Promise.allSettled([document.fonts.load('16px codicon'), document.fonts.ready]).then(() => true)`,
                    );
                } catch (error) {
                    console.error('Could not verify startup fonts:', error.message);
                }
                styled = true;
                showWhenReady();
            });
        }
        window
            .loadFile(
                path.join(appRoot, 'dist', 'index.html'),
                smoke
                    ? {
                          query: {
                              smoke: '1',
                              localDebug:
                                  fs.existsSync(localLuaExecutable) &&
                                  fs.existsSync(localSandboxLauncher)
                                      ? '1'
                                      : '0',
                          },
                      }
                    : {},
            )
            .catch((error) => {
                console.error('Could not load editor:', error.message);
                if (smoke) app.exit(1);
                else if (!window.isDestroyed()) {
                    if (splash && !splash.isDestroyed()) splash.destroy();
                    dialog.showErrorBox('Catfood', 'Could not start the editor.');
                    window.destroy();
                }
            });
        if (smoke) {
            const occurrenceErrors = [];
            window.webContents.on('console-message', (event) => {
                console.log(event.message);
                if (event.message.includes('Unexpected error during occurrence request'))
                    occurrenceErrors.push(event.message);
            });
            window.webContents.once('did-finish-load', async () => {
                try {
                    const result = await window.webContents
                        .executeJavaScript(`new Promise((resolve, reject) => {
                    window.__catfoodSmokeRejections = [];
                    window.addEventListener('unhandledrejection', event => window.__catfoodSmokeRejections.push(String(event.reason?.stack || event.reason)));
                    let retries = 0;
                    const poll = setInterval(() => {
                        if (window.__catfoodSmoke) {
                            clearInterval(poll);
                            try { resolve(window.__catfoodSmoke()); } catch (error) { reject(error.message); }
                        } else if (++retries > 80) { clearInterval(poll); reject('Editor did not initialize'); }
                    }, 150);
                })`);
                    if (!result.ok) throw new Error(JSON.stringify(result));
                    await window.webContents.executeJavaScript(
                        "window.dispatchEvent(new KeyboardEvent('keydown',{key:'o',ctrlKey:true}))",
                    );
                    let importedId = null;
                    for (let attempt = 0; attempt < 25 && !importedId; attempt++) {
                        importedId = await window.webContents.executeJavaScript(
                            "document.querySelector('#tabs .tab.active .tab-open')?.textContent.includes('import-fixture') ? document.querySelector('#tabs .tab.active').dataset.orderTab : null",
                        );
                        if (!importedId) await new Promise((resolve) => setTimeout(resolve, 100));
                    }
                    if (!importedId)
                        throw Error('Native open-file shortcut did not import the fixture');
                    const importedPath = workspace.reveal({ id: importedId });
                    fs.writeFileSync(importedPath, 'print("External update")');
                    let noticeReady = false;
                    for (let attempt = 0; attempt < 50 && !noticeReady; attempt++) {
                        noticeReady = await window.webContents.executeJavaScript(
                            "!document.getElementById('external-change').hidden && !document.getElementById('external-reload').hidden",
                        );
                        if (!noticeReady) await new Promise((resolve) => setTimeout(resolve, 100));
                    }
                    if (!noticeReady) throw Error('External file change was not detected');
                    await window.webContents.executeJavaScript(
                        "document.getElementById('external-reload').click()",
                    );
                    let reloadDone = false;
                    for (let attempt = 0; attempt < 30 && !reloadDone; attempt++) {
                        reloadDone =
                            workspace.inspect([importedId])[0].state === 'unchanged' &&
                            (await window.webContents.executeJavaScript(
                                "document.getElementById('external-change').hidden && document.querySelector('#code-editor .view-lines')?.textContent.includes('External') && document.querySelector('#code-editor .view-lines')?.textContent.includes('update')",
                            ));
                        if (!reloadDone) await new Promise((resolve) => setTimeout(resolve, 100));
                    }
                    if (!reloadDone) {
                        const diagnostic = await window.webContents.executeJavaScript(
                            "({hidden:document.getElementById('external-change').hidden,lines:document.querySelector('#code-editor .view-lines')?.textContent,stored:JSON.parse(localStorage.getItem('catfood-workspace-v1')).scripts.find(s=>s.id===JSON.parse(localStorage.getItem('catfood-workspace-v1')).active)?.content})",
                        );
                        throw Error(
                            'External reload did not update the editor and baseline: ' +
                                JSON.stringify({
                                    disk: workspace.inspect([importedId])[0],
                                    diagnostic,
                                }),
                        );
                    }
                    await window.webContents.executeJavaScript(
                        "document.querySelector('#tabs .tab.active .tab-open').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:300,clientY:48}));document.querySelector('[data-context=deleteFile]').click()",
                    );
                    for (let attempt = 0; attempt < 30 && fs.existsSync(importedPath); attempt++)
                        await new Promise((resolve) => setTimeout(resolve, 100));
                    if (fs.existsSync(importedPath))
                        throw Error('External fixture cleanup did not complete');
                    result.externalReload = true;
                    await window.webContents.executeJavaScript(
                        "document.getElementById('new-tab').click(); document.getElementById('settings-open').click(); document.querySelector('[data-settings-section=mcp]').click(); document.getElementById('mcp-enable').click(); document.getElementById('mcp-source').click(); document.getElementById('mcp-proposals').click()",
                    );
                    const waitForBridge = async (predicate) => {
                        for (let attempt = 0; attempt < 35; attempt++) {
                            try {
                                const context = mcpBridge.context();
                                if (predicate(context)) return context;
                            } catch {}
                            await new Promise((resolve) => setTimeout(resolve, 100));
                        }
                        throw Error('MCP editor bridge did not update');
                    };
                    const current = await waitForBridge(
                        (context) =>
                            context.proposalsAllowed &&
                            context.active?.name.startsWith('untitled-'),
                    );
                    const expected = 'print("Hello from a reviewed edit!")';
                    mcpBridge.propose({
                        documentId: current.active.id,
                        revision: current.active.revision,
                        text: expected,
                        summary: 'Review a greeting change',
                    });
                    let reviewReady = false;
                    for (let attempt = 0; attempt < 25 && !reviewReady; attempt++) {
                        reviewReady = await window.webContents.executeJavaScript(
                            "!document.getElementById('mcp-review').hidden && document.getElementById('mcp-after').textContent.includes('reviewed edit')",
                        );
                        if (!reviewReady) await new Promise((resolve) => setTimeout(resolve, 100));
                    }
                    if (!reviewReady || mcpBridge.context().active.source !== current.active.source)
                        throw Error('MCP proposal was not isolated for review');
                    await window.webContents.executeJavaScript(
                        "document.getElementById('mcp-apply').click()",
                    );
                    await waitForBridge((context) => context.active?.source === expected);
                    if (mcpBridge.proposal()) throw Error('Reviewed proposal was not consumed');
                    await window.webContents.executeJavaScript(
                        "window.dispatchEvent(new KeyboardEvent('keydown',{key:'w',ctrlKey:true})); document.getElementById('settings-open').click(); document.querySelector('[data-settings-section=mcp]').click(); document.getElementById('mcp-enable').click(); document.getElementById('settings-back').click()",
                    );
                    await new Promise((resolve) => setTimeout(resolve, 150));
                    try {
                        mcpBridge.context();
                        throw Error('MCP context remained available after disabling');
                    } catch (error) {
                        if (error.message.includes('remained available')) throw error;
                    }
                    result.mcpLiveReview = true;
                    window.setSize(1261, 820);
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    window.setSize(1260, 820);
                    await new Promise((resolve) => setTimeout(resolve, 300));
                    const image = await window.webContents.capturePage();
                    const previewRoot = path.join(
                        app.isPackaged ? app.getPath('userData') : appRoot,
                        'output',
                        'previews',
                    );
                    fs.mkdirSync(previewRoot, { recursive: true });
                    fs.writeFileSync(path.join(previewRoot, 'preview.png'), image.toPNG());
                    await window.webContents.executeJavaScript(
                        "document.querySelector('#tabs .tab-open').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:350,clientY:54}))",
                    );
                    await new Promise((resolve) => setTimeout(resolve, 160));
                    await window.webContents.executeJavaScript(
                        "document.getElementById('tree-menu').getAnimations().forEach(animation=>animation.finish())",
                    );
                    window.setSize(1261, 820);
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    window.setSize(1260, 820);
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    const contextPreview = await window.webContents.capturePage();
                    fs.writeFileSync(
                        path.join(previewRoot, 'preview-context.png'),
                        contextPreview.toPNG(),
                    );
                    await window.webContents.executeJavaScript(
                        "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))",
                    );
                    await window.webContents.executeJavaScript(
                        "document.getElementById('sidebar-toggle').click()",
                    );
                    await new Promise((resolve) => setTimeout(resolve, 300));
                    window.setSize(1261, 820);
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    const sidebar = await window.webContents.capturePage();
                    fs.writeFileSync(
                        path.join(previewRoot, 'preview-sidebar.png'),
                        sidebar.toPNG(),
                    );
                    await window.webContents.executeJavaScript(
                        "document.getElementById('sidebar-toggle').click()",
                    );
                    await new Promise((resolve) => setTimeout(resolve, 300));
                    window.setSize(1260, 820);
                    await window.webContents.executeJavaScript(
                        "document.getElementById('home-tab').click()",
                    );
                    await new Promise((resolve) => setTimeout(resolve, 200));
                    const home = await window.webContents.capturePage();
                    fs.writeFileSync(path.join(previewRoot, 'preview-home.png'), home.toPNG());
                    await window.webContents.executeJavaScript(
                        "document.getElementById('add-autorun').click()",
                    );
                    await new Promise((resolve) => setTimeout(resolve, 150));
                    const autorun = await window.webContents.capturePage();
                    fs.writeFileSync(
                        path.join(previewRoot, 'preview-autorun.png'),
                        autorun.toPNG(),
                    );
                    await window.webContents.executeJavaScript(
                        "document.getElementById('autorun-close').click(); document.querySelector('#tabs [data-file]').click()",
                    );
                    window.setSize(940, 640);
                    await new Promise((resolve) => setTimeout(resolve, 300));
                    const fits = await window.webContents.executeJavaScript(
                        "document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight && document.getElementById('code-editor').clientHeight > 100",
                    );
                    if (!fits) throw Error('Minimum window size layout check failed');
                    const small = await window.webContents.capturePage();
                    fs.writeFileSync(path.join(previewRoot, 'preview-small.png'), small.toPNG());
                    window.setSize(1260, 820);
                    await window.webContents.executeJavaScript(
                        "document.getElementById('theme-toggle').click()",
                    );
                    await new Promise((resolve) => setTimeout(resolve, 300));
                    window.setSize(1261, 820);
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    window.setSize(1260, 820);
                    await new Promise((resolve) => setTimeout(resolve, 200));
                    const light = await window.webContents.capturePage();
                    fs.writeFileSync(path.join(previewRoot, 'preview-light.png'), light.toPNG());
                    await window.webContents.executeJavaScript(
                        "document.getElementById('theme-toggle').click(); document.getElementById('settings-open').click(); document.querySelector('[data-settings-section=editor]').click()",
                    );
                    await new Promise((resolve) => setTimeout(resolve, 280));
                    window.setSize(1261, 820);
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    window.setSize(1260, 820);
                    await new Promise((resolve) => setTimeout(resolve, 140));
                    const settingsPreview = await window.webContents.capturePage();
                    fs.writeFileSync(
                        path.join(previewRoot, 'preview-settings.png'),
                        settingsPreview.toPNG(),
                    );
                    await window.webContents.executeJavaScript(
                        "document.querySelector('[data-settings-section=appearance]').click(); document.querySelector('[data-select-for=theme-mode]').click(); document.getElementById('themed-select-menu').getAnimations().forEach(a=>a.finish())",
                    );
                    window.setSize(1261, 820);
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    window.setSize(1260, 820);
                    await new Promise((resolve) => setTimeout(resolve, 140));
                    const selectPreview = await window.webContents.capturePage();
                    fs.writeFileSync(
                        path.join(previewRoot, 'preview-select.png'),
                        selectPreview.toPNG(),
                    );
                    await window.webContents.executeJavaScript('window.__catfoodProfilePreview()');
                    await new Promise((resolve) => setTimeout(resolve, 150));
                    fs.writeFileSync(
                        path.join(previewRoot, 'preview-profiling.png'),
                        (await window.webContents.capturePage()).toPNG(),
                    );
                    await window.webContents.executeJavaScript(
                        "document.getElementById('settings-open').click();document.querySelector('[data-settings-section=workspace]').click();document.getElementById('settings-view').getAnimations({subtree:true}).forEach(a=>a.finish())",
                    );
                    window.setSize(1261, 820);
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    window.setSize(1260, 820);
                    await new Promise((resolve) => setTimeout(resolve, 150));
                    fs.writeFileSync(
                        path.join(previewRoot, 'preview-memory-guard.png'),
                        (await window.webContents.capturePage()).toPNG(),
                    );
                    const rejections = await window.webContents.executeJavaScript(
                        'window.__catfoodSmokeRejections',
                    );
                    if (rejections.length)
                        throw Error('Unhandled UI promise rejection: ' + rejections.join('\n'));
                    if (occurrenceErrors.length)
                        throw Error('Monaco occurrence errors: ' + occurrenceErrors.join('\n'));
                    console.log('Catfood UI smoke test passed:', JSON.stringify(result));
                    app.exit(0);
                } catch (error) {
                    console.error(error);
                    app.exit(1);
                }
            });
        }
    });
app.on('window-all-closed', () => app.quit());
