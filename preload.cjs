const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('catfoodDesktop', {
    runtimeStatus: () => ipcRenderer.invoke('catfood:runtime-status'),
    startLocalDebug: (record) => ipcRenderer.invoke('catfood:local-debug-start', record),
    loadForgeSnapshot: () => ipcRenderer.invoke('catfood:local-debug-snapshot-load'),
    localDebugCommand: (action) => ipcRenderer.invoke('catfood:local-debug-command', action),
    stopLocalDebug: () => ipcRenderer.invoke('catfood:local-debug-stop'),
    onLocalDebugEvent: (callback) => {
        const listener = (_event, record) => callback(record);
        ipcRenderer.on('catfood:local-debug-event', listener);
        return () => ipcRenderer.removeListener('catfood:local-debug-event', listener);
    },
    attach: () => ipcRenderer.invoke('catfood:attach'),
    reloadRuntime: () => ipcRenderer.invoke('catfood:reload-runtime'),
    execute: (source) => ipcRenderer.invoke('catfood:execute', source),
    startScript: (record) => ipcRenderer.invoke('catfood:start-script', record),
    stopScript: (documentId) => ipcRenderer.invoke('catfood:stop-script', documentId),
    onScriptUpdates: (callback) => {
        const listener = (_event, record) => callback(record);
        ipcRenderer.on('catfood:script-updates', listener);
        return () => ipcRenderer.removeListener('catfood:script-updates', listener);
    },
    saveSource: (record) => ipcRenderer.invoke('catfood:save-source', record),
    revealSource: (record) => ipcRenderer.invoke('catfood:reveal-source', record),
    moveFolder: (record) => ipcRenderer.invoke('catfood:move-folder', record),
    openFiles: (folders) => ipcRenderer.invoke('catfood:open-files', folders),
    importDropped: (files, folders) =>
        ipcRenderer.invoke('catfood:import-dropped', {
            files: Array.from(files)
                .map((file) => webUtils.getPathForFile(file))
                .filter(Boolean),
            folders,
        }),
    duplicateSource: (record) => ipcRenderer.invoke('catfood:duplicate-source', record),
    inspectFiles: (files) => ipcRenderer.invoke('catfood:inspect-files', files),
    fileHistory: (record) => ipcRenderer.invoke('catfood:file-history', record),
    historyVersion: (record) => ipcRenderer.invoke('catfood:history-version', record),
    reloadFile: (record) => ipcRenderer.invoke('catfood:reload-file', record),
    deleteFile: (record) => ipcRenderer.invoke('catfood:delete-file', record),
    saveAs: (record) => ipcRenderer.invoke('catfood:save-as', record),
    saveConfig: (record) => ipcRenderer.invoke('catfood:save-config', record),
    revealConfig: (record) => ipcRenderer.invoke('catfood:reveal-config', record),
    copyMcpConfig: () => ipcRenderer.invoke('catfood:mcp-copy-config'),
    mcpSync: (data) => ipcRenderer.invoke('catfood:mcp-sync', data),
    mcpAccept: (data) => ipcRenderer.invoke('catfood:mcp-accept', data),
    mcpDismiss: (id) => ipcRenderer.invoke('catfood:mcp-dismiss', id),
    setUiScale: (percent) => ipcRenderer.invoke('catfood:ui-scale', percent),
    workspaceInfo: () => ipcRenderer.invoke('catfood:workspace-info'),
    openWorkspace: () => ipcRenderer.invoke('catfood:open-workspace'),
    openDocs: () => ipcRenderer.invoke('catfood:open-docs'),
    windowAction: (action) => ipcRenderer.invoke('catfood:window-action', action),
    windowState: () => ipcRenderer.invoke('catfood:window-state'),
    onWindowState: (callback) => {
        ipcRenderer.on('catfood:window-state-changed', (_event, state) => callback(state));
    },
});
