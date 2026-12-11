const assert = require('node:assert/strict');
const path = require('node:path');
const projectRoot = path.resolve(__dirname, '../..');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const { createEditorIpcPolicy } = require('../../editor-ipc-policy.cjs');

function fixture() {
    const file = path.join(projectRoot, 'dist', 'index.html');
    const url = pathToFileURL(file).href;
    const frame = { url };
    const window = { isDestroyed: () => false, webContents: { mainFrame: frame } };
    const event = { sender: window.webContents, senderFrame: frame };
    return { window, frame, event, url, ...createEditorIpcPolicy(window, file) };
}

test('only the trusted editor top frame can invoke IPC', () => {
    const { window, frame, event, url, authorized } = fixture();
    assert.equal(authorized(event), true);
    frame.url = url + '?smoke=1#editor';
    assert.equal(authorized(event), true);
    assert.equal(authorized({ ...event, sender: {} }), false);
    assert.equal(authorized({ ...event, senderFrame: { url } }), false);
    assert.equal(authorized({ ...event, senderFrame: null }), false);
    assert.equal(authorized(null), false);
    frame.url = pathToFileURL(path.join(projectRoot, 'splash.html')).href;
    assert.equal(authorized(event), false);
    frame.url = 'https://example.invalid/';
    assert.equal(authorized(event), false);
    frame.url = url;
    window.isDestroyed = () => true;
    assert.equal(authorized(event), false);
});

test('permissions default to deny except trusted sanitized clipboard writes', () => {
    const { allowPermission, window, url } = fixture();
    const details = { isMainFrame: true, requestingUrl: url };
    assert.equal(allowPermission(window.webContents, 'clipboard-sanitized-write', details), true);
    assert.equal(allowPermission(window.webContents, 'clipboard-read', details), false);
    assert.equal(allowPermission(window.webContents, 'media', details), false);
    assert.equal(
        allowPermission(window.webContents, 'clipboard-sanitized-write', {
            ...details,
            isMainFrame: false,
        }),
        false,
    );
    assert.equal(allowPermission({}, 'clipboard-sanitized-write', details), false);
    assert.equal(allowPermission(window.webContents, 'clipboard-sanitized-write', {}), false);
});
