const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

async function checkReload(runtime,{mapper,pid,directory}){
    const sessionFile=path.join(directory,'game-session.json');
    const invalid=spawnSync(mapper,['--pid',String(pid),'--replace'],{input:Buffer.alloc(32),encoding:'utf8',timeout:12000,windowsHide:true});
    assert.equal(invalid.status,2);assert(!invalid.stdout.includes('CATFOOD_RETIRED'));assert(invalid.stderr.includes('retirement failed'));
    assert((await runtime.execute('assert(catfood.api_version==78); print("old runtime alive")')).ok);
    console.log('Wrong-key retirement rejected; original runtime remains responsive');
    for(let i=0;i<8;i++){
        const previous=JSON.parse(fs.readFileSync(sessionFile,'utf8'));
        const run=await runtime.start({documentId:'reload-owned',source:'marker="old"; catfood.every(0.01,function() end); task.delay(86400,function() error("retired delay ran") end); task.spawn(function() task.wait(86400); error("retired task resumed") end); task.wait(86400)'});
        assert(run.running,run.output);
        const pending=runtime.reload();assert(runtime.isReloading());
        await assert.rejects(runtime.reload(),/already in progress/);
        await assert.rejects(runtime.execute('error("must not run")'),/in progress/);
        await assert.rejects(runtime.start({documentId:'blocked',source:'error("must not run")'}),/in progress/);
        const result=await pending;
        assert(result.ok&&result.pid===pid&&result.runtime.apiVersion===78);
        assert(result.scriptEvents.some(event=>event.id===run.id&&event.state==='stopped'&&event.reason==='runtime-reloaded'));
        assert(!runtime.isReloading()&&!runtime.hasManagedScripts());
        const saved=JSON.parse(fs.readFileSync(sessionFile,'utf8'));assert.notEqual(saved.key,previous.key);assert.equal(saved.reloads,i+1);
        const fresh=await runtime.execute('assert(marker==nil); assert(type(mc.fps())=="number"); print("new runtime alive")');assert(fresh.ok,fresh.output);
    }
    await assert.rejects(runtime.reload(),/Eight runtime reloads/);
    const reopened=require('../../../runtime.cjs').createRuntime({app:{getPath:()=>directory,isPackaged:false}});
    await assert.rejects(reopened.reload(),/Eight runtime reloads/);
    assert((await runtime.execute('print("still alive after reload limit")')).ok);
    console.log('Eight same-PID reloads, owned task cleanup, key rotation, request gating, fresh VMs, and reload limit passed');
}
module.exports={checkReload};
async function checkReloadTimeout(runtime,{mapper,pid,directory}){
    const sessionFile=path.join(directory,'game-session.json'),session=JSON.parse(fs.readFileSync(sessionFile,'utf8'));
    const busy=runtime.execute('mc.health()').catch(error=>error);
    await new Promise(resolve=>setTimeout(resolve,100));
    const replacement=spawnSync(mapper,['--pid',String(pid),'--replace'],{input:Buffer.from(session.key,'hex'),encoding:'utf8',timeout:12000,windowsHide:true});
    assert.equal(replacement.status,2);assert(!replacement.stdout.includes('CATFOOD_RETIRED')&&!replacement.stdout.includes('CATFOOD_SESSION'));assert(replacement.stderr.includes('threads did not exit'));
    process.kill(pid,0);await busy;
    await new Promise(resolve=>setTimeout(resolve,3500));
    const fresh=spawnSync(mapper,['--pid',String(pid)],{encoding:'utf8',timeout:12000,windowsHide:true});assert.equal(fresh.status,0,fresh.stderr);
    const match=/^CATFOOD_SESSION (\d+) ([0-9a-f]{64})$/m.exec(fresh.stdout);assert(match&&Number(match[1])===pid);
    fs.writeFileSync(sessionFile,JSON.stringify({pid,key:match[2]}));
    const recovered=require('../../../runtime.cjs').createRuntime({app:{getPath:()=>directory,isPackaged:false}});
    assert.equal((await recovered.describe()).apiVersion,78);
    console.log('Blocked Java call prevents replacement; Java survives and remapping succeeds after retirement completes');
}
module.exports.checkReloadTimeout=checkReloadTimeout;
