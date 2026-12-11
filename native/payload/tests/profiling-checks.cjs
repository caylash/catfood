const assert=require('node:assert/strict');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkProfiling(runtime,{managed=false}={}){
    let serial=0,passed=0;
    const start=async(source,memoryLimitMb=8)=>{const documentId='profile-'+(++serial),run=await runtime.start({documentId,name:'Profile '+serial,source,memoryLimitMb});assert(run.profile,run.profileError||JSON.stringify(run));return {...run,documentId};};
    const finish=async(run,state='finished')=>{let last=run,output=run.output||'';const deadline=Date.now()+10000;while(last.running&&Date.now()<deadline){for(const event of await runtime.poll())if(event.id===run.id){last=event;output+=event.output;}if(last.running)await delay(10);}assert(!last.running,output);assert.equal(last.state,state,output);assert(last.profile,last.profileError);return {...last,output};};
    const one=await finish(await start("local t={};for i=1,100 do t[i]=string.rep(tostring(i),100)end;print('one shot')"));
    assert.equal(one.profile.memoryBytes,0);assert(one.profile.peakMemoryBytes>0);assert.equal(one.profile.memoryLimitBytes,8388608);assert.equal(one.profile.calls,1);assert.equal(one.profile.tasks,0);assert.equal(one.profile.listeners,0);assert.equal(one.profile.callbacks[0].kind,'main');assert.equal(one.profile.callbacks[0].source,'Catfood');passed++;
    const began=Date.now(),waiting=await finish(await start("task.wait(.25);print('waited')"));assert(Date.now()-began>=200);assert(waiting.profile.totalMs<Date.now()-began-100);assert.equal(waiting.profile.callbacks[0].calls,2);passed++;
    const timed=await finish(await start("local n=0\nlocal timer\ntimer=catfood.every(.02,function() n=n+1;local t=string.rep('a',n*1000);if n==3 then timer.disconnect()end end)\ntask.wait(.15);assert(n==3)"));
    const callback=timed.profile.callbacks.find(site=>site.kind==='every');assert.equal(callback.line,3);assert.equal(callback.calls,3);assert.equal(callback.errors,0);assert(callback.totalMs>=callback.maxMs);passed++;
    const tasks=await finish(await start("task.spawn(function()for i=1,4 do task.wait(.01)end end);task.wait(.15)"));assert.equal(tasks.profile.callbacks.find(site=>site.kind==='task').calls,5);passed++;
    const broken=await finish(await start("catfood.after(.01,function()error('Expected profiled callback failure')end)"),'failed');assert(broken.output.includes('Expected profiled callback failure'));assert.equal(broken.profile.callbacks.find(site=>site.kind==='after').errors,1);passed++;
    if(managed){
        const game=await finish(await start("local ticks,keys,mice,joins=0,0,0,0;local s={catfood.on_tick(function()ticks=ticks+1 end),catfood.on_key('F6',function()keys=keys+1 end),catfood.on_mouse(2,function()mice=mice+1 end),catfood.on_world_join(function()joins=joins+1 end)};task.wait(.5);for _,c in ipairs(s)do c.disconnect()end;assert(ticks>0 and keys>0 and mice>0 and joins==1)"));
        for(const kind of ['tick','key','mouse','world_join'])assert(game.profile.callbacks.some(site=>site.kind===kind&&site.calls>0),kind);passed++;
    }
    const retained=[];
    for(const memoryLimitMb of [4,8,16,32,64]){
        const failed=await finish(await start("local chunks={};for i=1,500 do chunks[i]=string.rep(tostring(i),262144)end",memoryLimitMb),'failed');
        assert(failed.output.includes('memory'),failed.output);assert.equal(failed.profile.memoryLimitBytes,memoryLimitMb*1048576);assert(failed.profile.peakMemoryBytes<=failed.profile.memoryLimitBytes);assert(failed.profile.allocationDenials>0);assert.equal(failed.profile.memoryBytes,0);passed++;
        const recovered=await finish(await start("assert(2+2==4);print('recovered')",memoryLimitMb));assert(recovered.output.includes('recovered'));passed++;
    }
    const first=await start('task.wait(60)',4),second=await start('task.wait(60)',16);retained.push(first,second);
    const live=await runtime.poll();for(const run of retained){const event=live.find(event=>event.id===run.id);assert(event?.running);assert(event.profile.memoryBytes>0&&event.profile.tasks===1);assert.equal(event.profile.memoryLimitBytes,run.profile.memoryLimitBytes);}
    for(const invalid of [0,3,9,65,'8',null,NaN,Infinity])await assert.rejects(runtime.start({documentId:first.documentId,source:'error("must not execute")',memoryLimitMb:invalid}),/memory guard/);
    assert((await runtime.poll()).some(event=>event.id===first.id&&event.running));
    for(const run of retained){await runtime.stop(run.documentId);await finish(run,'stopped');}passed++;
    const many=await finish(await start("for i=1,45 do local f=assert(loadstring('return function()end','profile-site-'..i))();task.spawn(f);task.wait(.002)end"));assert.equal(many.profile.callbacks.length,33);assert(many.profile.callbacks.some(site=>site.kind==='other'&&site.calls>=14));passed++;
    const flooded=await finish(await start("print(string.rep('x',70000));catfood.after(.01,function()print('after flood')end)"));assert(flooded.output.includes('output truncated'));assert(flooded.output.includes('after flood'));assert(flooded.profile.calls>=2);passed++;
    const active=[];for(let i=0;i<8;i++)active.push(await start('task.wait(60)'));
    const all=await runtime.poll();assert.equal(all.filter(event=>event.running).length,8);for(const run of active)assert(all.find(event=>event.id===run.id).profile);
    for(const run of active){await runtime.stop(run.documentId);await finish(run,'stopped');}passed++;
    console.log(passed+' native profiling, memory guard, final snapshots and transport checks passed');
}
module.exports={checkProfiling};
