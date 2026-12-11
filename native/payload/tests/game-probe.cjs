const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRuntime } = require('../../../runtime.cjs');

const pid = Number(process.argv[2]);
const key = process.argv[3];
if (!Number.isInteger(pid) || !/^[0-9a-f]{64}$/.test(key || '')) throw Error('usage: node game-probe.cjs <pid> <session-key>');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-game-probe-'));
fs.writeFileSync(path.join(directory, 'game-session.json'), JSON.stringify({ pid, key }));
const runtime = createRuntime({ app: { getPath: () => directory, isPackaged: false } });
runtime.execute('print("player:", mc.player_name())').then(result => {
    console.log(JSON.stringify(result));
    if (!result.ok) process.exitCode = 1;
}).catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
    if (fs.realpathSync(directory).startsWith(fs.realpathSync(os.tmpdir()) + path.sep))
        fs.rmSync(directory, { recursive: true, force: true });
});
