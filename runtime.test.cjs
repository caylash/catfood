const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { createRuntime, parseRuntimeInfo } = require('./runtime.cjs');

async function main() {
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t1\tlegacy\t\n').updateNeeded, true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t2\t0.2.0\tmc.health\n').updateNeeded, true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t3\t0.3.0\tmc.health\n').updateNeeded, true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t4\t0.4.0\tmc.health\n').updateNeeded, true);
    assert.deepEqual(parseRuntimeInfo('CATFOOD_INFO\t5\t0.5.0\tmc.health,mc.position\n').functions, ['mc.health','mc.position']);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t5\t0.5.0\tmc.health\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t6\t0.6.0\tmc.health\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t7\t0.7.0\tmc.health\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t10\t0.10.0\tmc.health\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t11\t0.11.0\tmc.health,mc.saturation\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t12\t0.12.0\tmc.air,mc.flying\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t13\t0.13.0\tmc.armor_slot\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t14\t0.14.0\tmc.absorption,mc.using_item\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t15\t0.15.0\tmc.mob_esp\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t30\t0.30.0\tmc.mobs,mc.nearest_mob\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t64\t0.64.0\tmc.biome,mc.light\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t68\t0.68.0\tmc.biome,mc.light\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t69\t0.69.0\tmc.biome,mc.light\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t70\t0.70.0\tmc.biome,mc.light\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t71\t0.71.0\tmc.biome,mc.light\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t72\t0.72.0\tmc.biome,mc.light\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t73\t0.73.0\tmc.biome,mc.light\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t78\t0.78.0\tmc.biome,mc.light\n').updateNeeded,false);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t8\t0.8.0\tmc.health\n').updateNeeded,true);
    assert.equal(parseRuntimeInfo('CATFOOD_INFO\t9\t0.9.0\tmc.health\n').updateNeeded,true);
    assert.throws(()=>parseRuntimeInfo('untrusted output'));
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-runtime-test-'));
    const pid = process.pid + 1000000;
    const key = randomBytes(32);
    const pipe = `\\\\.\\pipe\\catfood-${pid}`;
    fs.writeFileSync(path.join(directory,'game-session.json'),JSON.stringify({pid,key:key.toString('hex')}));
    let legacy = false, processing = false;
    const server = net.createServer(socket=>{
        let input=Buffer.alloc(0),handled=false;
        socket.on('error',()=>{});
        socket.on('data',bytes=>{
            input=Buffer.concat([input,bytes]);
            if(handled||input.length<36||input.length<36+input.readUInt32LE(32))return;
            handled=true;
            assert(input.subarray(0,32).equals(key));
            assert.equal(processing,false,'Runtime requests must be serialized');
            processing=true;
            const source=input.subarray(36).toString('utf8');
            const output=source.includes('CATFOOD_INFO')
                ? (legacy?'CATFOOD_INFO\t1\tlegacy\t\n':'CATFOOD_INFO\t10\t0.10.0\tmc.health,mc.position\n')
                : 'reply:'+source;
            const body=Buffer.from(output),frame=Buffer.alloc(5+body.length);
            frame[0]=source==='invalid-status'?9:1;frame.writeUInt32LE(body.length,1);body.copy(frame,5);
            if(source==='partial'){processing=false;socket.end(frame.subarray(0,3));return;}
            socket.write(frame.subarray(0,2));
            setTimeout(()=>{processing=false;socket.end(frame.subarray(2));},15);
        });
    });
    try {
        const runtime=createRuntime({app:{getPath:()=>directory,isPackaged:false}});
        const starting=runtime.execute('startup');
        await new Promise(resolve=>setTimeout(resolve,60));
        server.listen(pipe);await once(server,'listening');
        assert.equal((await starting).output,'reply:startup');
        assert.equal((await runtime.status()).runtime.version,'0.10.0');
        const results=await Promise.all([runtime.execute('first'),runtime.execute('second')]);
        assert.deepEqual(results.map(r=>r.output),['reply:first','reply:second']);
        await assert.rejects(runtime.execute('invalid-status'),/Invalid Minecraft response status/);
        await assert.rejects(runtime.execute('partial'),/closed the connection/);
        await assert.rejects(runtime.execute('x'.repeat(1031*1031+1)),/1 MiB/);
        assert.equal((await runtime.execute('recovered')).ok,true);
        legacy=true;assert.equal((await runtime.describe()).updateNeeded,true);
        await assert.rejects(runtime.reload(),/Restart Minecraft once/);
        assert.equal(runtime.isReloading(),false);
        await new Promise(resolve=>server.close(resolve));
        assert.equal((await runtime.status()).attached,false);
        assert(fs.existsSync(path.join(directory,'game-session.json')),'A transient failure must not erase the session key');
        server.listen(pipe);await once(server,'listening');
        assert.equal((await runtime.status()).attached,true);
        console.log('Runtime protocol, serialization, capabilities, and recovery tests passed');
    } finally {
        await new Promise(resolve=>server.close(resolve));
        if(fs.realpathSync(directory).startsWith(fs.realpathSync(os.tmpdir())+path.sep))fs.rmSync(directory,{recursive:true,force:true});
    }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
