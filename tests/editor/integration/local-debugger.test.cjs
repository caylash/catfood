const assert = require('node:assert/strict');
const path = require('node:path');
const projectRoot = path.resolve(__dirname, '../../..');
const fs = require('node:fs');
const { createLocalDebugger } = require('../../../local-debugger.cjs');

const standaloneWorker = path.join(projectRoot, 'output/standalone-luajit/luajit.exe');
const executable =
    process.env.CATFOOD_LOCAL_LUAJIT ||
    (fs.existsSync(standaloneWorker)
        ? standaloneWorker
        : path.join(projectRoot, 'native/payload/build/luajit/src/luajit.exe'));
const launcher = path.join(projectRoot, 'local-sandbox/build/Release/catfood-local-sandbox.exe');
const driver = path.join(projectRoot, 'local-debugger.lua');
const bootstrap = path.join(projectRoot, 'native/payload/bootstrap.lua');
const sample =
    'local function double(n)\n local r=n*2\n return r\nend\nlocal a=3\nlocal b=double(a)\nprint(b)\n';

function run(source, breakpoints, actions, timeoutMs = 1000, snapshot) {
    return new Promise((resolve, reject) => {
        const events = [];
        const debuggerInstance = createLocalDebugger({
            executable,
            launcher,
            driver,
            bootstrap,
            timeoutMs,
            send(event) {
                events.push(event);
                try {
                    if (event.type === 'paused') {
                        const action = actions.shift();
                        assert(action, 'unexpected pause');
                        assert(
                            (action === 'stop'
                                ? debuggerInstance.stop()
                                : debuggerInstance.command(action)
                            ).ok,
                        );
                    } else if (['finished', 'error', 'stopped'].includes(event.type)) {
                        clearTimeout(watchdog);
                        assert.equal(actions.length, 0, 'unused debug actions');
                        resolve(events);
                    }
                } catch (error) {
                    clearTimeout(watchdog);
                    reject(error);
                    debuggerInstance.stop();
                }
            },
        });
        const watchdog = setTimeout(() => {
            reject(Error('Debugger test timed out'));
            debuggerInstance.stop();
        }, 5000);
        assert(debuggerInstance.start({ source, breakpoints, snapshot }).ok);
    });
}

(async () => {
    const validation = createLocalDebugger({
        executable,
        driver,
        bootstrap,
        launcher,
        send() {
            assert.fail('Invalid request launched a worker');
        },
    });
    for (const record of [
        null,
        { source: 42, breakpoints: [] },
        { source: 'x'.repeat(256 * 1024 + 1), breakpoints: [] },
        { source: 'print(1)', breakpoints: [0] },
        { source: 'print(1)', breakpoints: new Array(1001).fill(1) },
        { source: '\ud800', breakpoints: [] },
    ]) {
        assert.deepEqual(validation.start(record), { ok: false, error: 'Invalid debug request' });
    }
    const events = await run(sample, [6], ['continue', 'next', 'continue']);
    const paused = events.filter((event) => event.type === 'paused');
    assert.equal(paused[1].line, 6);
    assert(paused[1].locals.some((local) => local.name === 'a' && local.value === '3'));
    assert.equal(paused[2].line, 7);
    assert(paused[2].locals.some((local) => local.name === 'b' && local.value === '6'));
    assert(events.some((event) => event.type === 'output' && event.message === '6'));
    assert.equal(events.at(-1).type, 'finished');

    const stepped = await run(sample, [6], ['continue', 'step', 'continue']);
    assert(
        stepped.some(
            (event) =>
                event.type === 'paused' &&
                event.line === 2 &&
                event.locals.some((local) => local.name === 'n' && local.value === '3'),
        ),
    );
    assert.equal(stepped.at(-1).type, 'finished');

    const isolated = await run(
        'assert(mc == nil and io == nil and os == nil and debug == nil and require == nil)\nprint(number.clamp(12, 0, 10))',
        [],
        ['continue'],
    );
    assert(isolated.some((event) => event.type === 'output' && event.message === '10'));
    assert.equal(isolated.at(-1).type, 'finished');
    const restricted = await run(
        [
            'assert(load == nil and loadstring == nil and loadfile == nil and dofile == nil)',
            'assert(package == nil and ffi == nil and jit == nil and getfenv == nil and setfenv == nil)',
            'assert(string.dump == nil)',
            'local value, meta = {}, {}',
            'assert(setmetatable(value, meta) == value and getmetatable(value) == meta)',
            'assert(getmetatable(json.array()) == nil)',
            'assert(getmetatable(json.null) == nil)',
        ].join('\n'),
        [],
        ['continue'],
    );
    assert.equal(restricted.at(-1).type, 'finished');
    const objects = await run('print(json.encode(object.keys({b=2,a=1})))', [], ['continue']);
    assert(objects.some((event) => event.type === 'output' && event.message === '["a","b"]'));
    assert.equal(objects.at(-1).type, 'finished');
    const minecraftData = await run(
        'local p=minecraft.chunk_local(-1,16)\nprint(p.x,p.z)',
        [],
        ['continue'],
    );
    assert(minecraftData.some((event) => event.type === 'output' && event.message === '15\t0'));
    assert.equal(minecraftData.at(-1).type, 'finished');
    const colored = await run('print(color.to_hex(color.from_argb(-1)))', [], ['continue']);
    assert(colored.some((event) => event.type === 'output' && event.message === '#FFFFFF'));
    assert.equal(colored.at(-1).type, 'finished');
    const statistics = await run('print(stats.mean({1,2,3}))', [], ['continue']);
    assert(statistics.some((event) => event.type === 'output' && event.message === '2'));
    assert.equal(statistics.at(-1).type, 'finished');
    const delimited = await run(
        'print(csv.encode({{"Name", "Count"}, {"Stone", 3}}))',
        [],
        ['continue'],
    );
    assert(
        delimited.some(
            (event) => event.type === 'output' && event.message === 'Name,Count\r\nStone,3',
        ),
    );
    assert.equal(delimited.at(-1).type, 'finished');
    const localDuration = await run('print(duration.format(90,true))', [], ['continue']);
    assert(
        localDuration.some((event) => event.type === 'output' && event.message === '00:01:30.000'),
    );
    assert.equal(localDuration.at(-1).type, 'finished');
    const formatted = await run('print(fmt.number(1234,2))', [], ['continue']);
    assert(formatted.some((event) => event.type === 'output' && event.message === '1,234.00'));
    assert.equal(formatted.at(-1).type, 'finished');
    const modules = await run(
        'assert(type(text)=="table" and type(utf8)=="table" and type(array)=="table" and type(object)=="table" and type(number)=="table" and type(stats)=="table" and type(json)=="table" and type(csv)=="table" and type(color)=="table" and type(duration)=="table" and type(grid)=="table" and type(fmt)=="table" and type(minecraft)=="table")',
        [],
        ['continue'],
    );
    assert.equal(modules.at(-1).type, 'finished');
    const unicodeOutput = await run(
        'print(utf8.char(0x1f600), string.char(255))',
        [],
        ['continue'],
    );
    assert(unicodeOutput.some((event) => event.type === 'output' && event.message === '😀\t\\xff'));
    assert.equal(unicodeOutput.at(-1).type, 'finished');
    const longUnicode = await run(
        'local s=string.rep(utf8.char(0x1f600),600)\nprint(s,s,s)',
        [],
        ['continue'],
    );
    assert(
        longUnicode.some(
            (event) =>
                event.type === 'output' &&
                event.message.startsWith('😀') &&
                Buffer.byteLength(event.message) <= 4096,
        ),
    );
    assert.equal(longUnicode.at(-1).type, 'finished');
    const noSnapshot = await run(
        'assert(not snapshot.available() and snapshot.player() == nil and snapshot.world() == nil and snapshot.inventory_slot(0) == nil)',
        [],
        ['continue'],
    );
    assert.equal(noSnapshot.at(-1).type, 'finished');
    const fixture = JSON.parse(
        fs.readFileSync(
            path.join(projectRoot, 'tests/editor/fixtures/forge-snapshot.json'),
            'utf8',
        ),
    );
    const snapshot = await run(
        'assert(snapshot.available()); local p=snapshot.player(); p.health=0; assert(snapshot.player().health==18 and snapshot.position().x==-12.5 and snapshot.experience().level==5 and snapshot.rotation().yaw==90); assert(snapshot.world().biome=="Plains" and snapshot.world_time()==6000 and snapshot.fps()==120 and snapshot.captured_at()>0); assert(snapshot.inventory_slot(1)==nil and snapshot.held_item().name=="Stone" and #snapshot.inventory()==2 and snapshot.data().schema==1); print(snapshot.player().name,minecraft.inventory_summary(snapshot.inventory()).total_items)',
        [],
        ['continue'],
        1000,
        fixture,
    );
    assert(
        snapshot.some((event) => event.type === 'output' && event.message === 'ExamplePlayer\t67'),
    );
    assert.equal(snapshot.at(-1).type, 'finished');
    const layout = await run('print(json.encode(grid.rotate({{1,2},{3,4}})))', [], ['continue']);
    assert(layout.some((event) => event.type === 'output' && event.message === '[[3,1],[4,2]]'));
    assert.equal(layout.at(-1).type, 'finished');
    assert.equal((await run('local = 1', [], [])).at(-1).type, 'error');
    assert.match(
        (await run('error("test failure")', [], ['continue'])).at(-1).message,
        /test failure/,
    );
    assert.equal((await run('print("no")', [], ['stop'])).at(-1).type, 'stopped');
    assert.match(
        (await run('while true do end', [], ['continue'], 100)).at(-1).message,
        /timed out/,
    );
    const heapLimited = await run(
        'local value = string.rep("a", 33 * 1024 * 1024)\nprint(#value)',
        [],
        ['continue'],
        2000,
    );
    assert.equal(heapLimited.at(-1).type, 'error');
    assert.match(heapLimited.at(-1).message, /heap limit exceeded|memory limit exceeded/);
    console.log('Local debugger tests passed');
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
