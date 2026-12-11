const assert=require('node:assert/strict');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function checkMobEsp(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,denseMobs}) {
    let id=0;
    const start=source=>runtime.start({documentId:'esp-'+(++id),source});
    const bad=await runtime.execute('mc.mob_esp()');assert(!bad.ok&&bad.output.includes('managed Execute'),bad.output);
    let run=await start('for _,d in ipairs({0,-1,129,math.huge,0/0}) do assert(not pcall(mc.mob_esp,d)) end');assert(run.ok,run.output);
    if(!menu&&!noWorld&&(stallTasks||changedPlayer||worldMode==='changed')){
        run=await start('mc.mob_esp()');assert(!run.ok&&/query failed|timed out/.test(run.output),run.output);return;
    }
    const count=menu||noWorld?0:denseMobs?128:2;
    run=await start(`assert(mc.mob_esp()==${count}); assert(mc.mob_esp(5)==0); mc.clear_esp(); mc.clear_esp()`);assert(run.ok&&!run.running,run.output);
    const first=await start(`assert(mc.mob_esp(64)==${count}); catfood.every(0.05,function() assert(mc.mob_esp(64)==${count}) end)`);
    const second=await start(`assert(mc.mob_esp(64)==${count}); catfood.every(0.05,function() assert(mc.mob_esp(64)==${count}) end)`);
    assert(first.ok&&first.running&&second.ok&&second.running,JSON.stringify({first,second}));
    await runtime.stop('esp-'+(id-1));
    let stopped=false;
    for(let i=0;i<40&&!stopped;i++){for(const event of await runtime.poll()){if(event.id===first.id&&event.state==='stopped')stopped=true;assert(event.state!=='error',event.output);}await delay(20);}
    assert(stopped,'ESP owner did not stop');
    const fresh=await start('mc.clear_esp(); print("independent")');assert(fresh.ok,fresh.output);
    const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));
    const alive=await runtime.execute('print("after ESP retirement")');assert(alive.ok,alive.output);
    const cached=await start(`assert(mc.mob_esp(64)==${count}); mc.clear_esp()`);assert(cached.ok&&!cached.running,cached.output);
    console.log('Mob query, radius, independent ownership, Stop and runtime retirement passed');
}
module.exports={checkMobEsp};
