const { pathToFileURL } = require('node:url');

function createEditorIpcPolicy(window, editorFile) {
    const trustedUrl = pathToFileURL(editorFile).href;

    function isTrustedUrl(value) {
        if (typeof value !== 'string') return false;
        try {
            const url = new URL(value);
            url.search = '';
            url.hash = '';
            return url.href === trustedUrl;
        } catch {
            return false;
        }
    }

    function authorized(event) {
        if (window.isDestroyed() || !event || event.sender !== window.webContents) return false;
        try {
            const frame = event.senderFrame;
            return Boolean(
                frame && frame === window.webContents.mainFrame && isTrustedUrl(frame.url),
            );
        } catch {
            return false;
        }
    }

    function allowPermission(contents, permission, details) {
        return (
            !window.isDestroyed() &&
            contents === window.webContents &&
            permission === 'clipboard-sanitized-write' &&
            details?.isMainFrame === true &&
            isTrustedUrl(details.requestingUrl)
        );
    }

    return { authorized, allowPermission };
}

module.exports = { createEditorIpcPolicy };
