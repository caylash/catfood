const assert=require('node:assert/strict');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function checkWorldEvents(runtime,transition){
    const records=new Map();let serial=0;
    async function poll(){for(const event of await runtime.poll()){const old=records.get(event.id);records.set(event.id,{...event,output:(old?.output||'')+event.output});}}
    async function watch(ms){const deadline=Date.now()+ms;while(Date.now()<deadline){await poll();await delay(15);}}
    async function until(predicate){const deadline=Date.now()+3500;while(Date.now()<deadline){await poll();if(predicate())return;await delay(15);}throw Error('World events did not settle: '+JSON.stringify([...records.values()]));}
    async function start(source){const documentId='world-events-'+(++serial),run=await runtime.start({documentId,source});assert(run.ok,run.output);records.set(run.id,{...run,output:run.output});return {...run,documentId};}
    async function stop(run){await runtime.stop(run.documentId);await until(()=>records.get(run.id)?.state==='stopped');}
    const output=run=>records.get(run.id)?.output||'';

    await transition('menu');
    let run=await start('catfood.on_world_join(function() assert(mc.in_world()); print("join") end); catfood.on_world_leave(function() print("leave") end)');
    await watch(80);assert.equal(output(run),'');
    await transition('join');await until(()=>output(run)==='join\n');
    await watch(80);assert.equal(output(run),'join\n');
    await transition('respawn');await watch(80);assert.equal(output(run),'join\n');
    await transition('replace');await until(()=>output(run)==='join\nleave\njoin\n');
    await transition('worldless');await until(()=>output(run)==='join\nleave\njoin\nleave\n');
    await transition('join');await until(()=>output(run)==='join\nleave\njoin\nleave\njoin\n');
    await transition('menu');await until(()=>output(run)==='join\nleave\njoin\nleave\njoin\nleave\n');
    await stop(run);
    console.log('Observed join/leave, direct replacement order, same-world respawn, and worldless transitions passed');

    await transition('join');
    run=await start('catfood.on_world_leave(function() end); catfood.after(0.03,function() catfood.on_world_join(function() print("late join") end) end)');
    await until(()=>output(run)==='late join\n');await watch(60);assert.equal(output(run),'late join\n');await stop(run);
    run=await start('local c; c=catfood.on_world_join(function() print("one join"); c.disconnect(); c.disconnect() end)');
    await until(()=>records.get(run.id)?.state==='finished');assert.equal(output(run),'one join\n');
    const broken=await start('catfood.on_world_leave(function() error("leave callback failed") end)');
    const sibling=await start('catfood.on_world_join(function() print("sibling join") end)');await until(()=>output(sibling)==='sibling join\n');
    await transition('menu');await until(()=>records.get(broken.id)?.state==='failed');assert(output(broken).includes('leave callback failed'));
    await transition('join');await until(()=>output(sibling)==='sibling join\nsibling join\n');await stop(sibling);
    console.log('Current-world notification, late subscription, disconnect, callback failure, and sibling isolation passed');

    run=await start('local work; catfood.on_world_join(function() work=task.delay(86400,function() error("world leave failed to cancel delay") end); print("work started") end); catfood.on_world_leave(function() assert(task.cancel(work)); print("work cancelled") end)');
    await until(()=>output(run)==='work started\n');await transition('menu');await until(()=>output(run)==='work started\nwork cancelled\n');await stop(run);
    const stopped=output(run);await transition('join');await watch(80);assert.equal(output(run),stopped);
    run=await start('catfood.on_world_join(function() print("reload join") end); catfood.on_world_leave(function() error("leave emitted on retirement") end)');
    await until(()=>output(run)==='reload join\n');const reloaded=await runtime.reload();assert(reloaded.ok);assert(reloaded.scriptEvents.some(event=>event.id===run.id&&event.state==='stopped'));
    await transition('replace');await watch(80);assert(!runtime.hasManagedScripts());
    run=await start('local c; c=catfood.on_world_join(function() print("new runtime join"); c.disconnect() end)');
    await until(()=>records.get(run.id)?.state==='finished');assert.equal(output(run),'new runtime join\n');
    console.log('World callbacks can cancel tasks; Stop/reload remove subscriptions and replacement runtime observes the current world');
}
module.exports={checkWorldEvents};
