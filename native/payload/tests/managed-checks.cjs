const assert=require('node:assert/strict');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function checkManaged(runtime,{menu,noKeyFocus,keyScreen,stallTasks,createSibling,exitGame}) {
    let serial=0;const create=source=>runtime.start({documentId:'managed-'+(++serial),source});
    const collected=new Map();
    async function poll(){
        const events=await runtime.poll();
        for(const event of events){const old=collected.get(event.id)||{output:''};collected.set(event.id,{...event,output:old.output+event.output});}
        return events;
    }
    async function until(predicate,timeout=4000){const deadline=Date.now()+timeout;while(Date.now()<deadline){await poll();if(predicate())return;await delay(20);}throw Error('Managed runtime did not reach expected state: '+JSON.stringify([...collected.values()]));}
    async function watch(ms){const deadline=Date.now()+ms;while(Date.now()<deadline){await poll();await delay(20);}}
    async function stop(run){await runtime.stop('managed-'+run.document);await until(()=>collected.get(run.id)?.state==='stopped');}
    let run=await create('assert(newproxy==nil); local called=false; do local t=setmetatable({}, {__gc=function() called=true end}) end; collectgarbage("collect"); assert(not called); print("plain");');
    assert(run.ok&&!run.running&&run.output==='plain\n',JSON.stringify(run));
    for(const source of ['catfood.on_tick(1)','catfood.on_key("f6",function() end)','catfood.on_key("UNKNOWN",function() end)','for i=1,33 do catfood.on_tick(function() end) end']){
        const result=await create(source);assert(!result.ok&&!result.running,result.output);
    }
    const pending=runtime.start({documentId:'cancel-before-start',source:'while true do end'});
    await runtime.stop('cancel-before-start');const early=await pending;assert.equal(early.state,'stopped',early.output);
    console.log('Managed plain scripts, registration validation, finalizer restriction, and pre-start Stop passed');
    for(const source of [
        'catfood.after(-1,function() end)','catfood.after(0/0,function() end)','catfood.after(math.huge,function() end)',
        'catfood.after(86401,function() end)','catfood.every(0,function() end)','catfood.every(0.009,function() end)',
        'catfood.every(0.1,1)','catfood.after(0,false)','for i=1,33 do catfood.after(86400,function() end) end'
    ]){const invalid=await create(source);assert(!invalid.ok&&!invalid.running,invalid.output);}
    run=await create('local fired=false; catfood.after(0,function() assert(not fired); fired=true; print("once") end); assert(not fired)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'once\n');
    run=await create('catfood.after(0,function() print(mc.in_world(),mc.health()) end)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,menu?'false\tnil\n':'true\t18.5\n');
    run=await create('local n=0; local function step() n=n+1; if n<40 then catfood.after(0,step) else print("chain",n) end end; catfood.after(0,step)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'chain\t40\n');
    run=await create('local n=0; local c; c=catfood.every(0.02,function() n=n+1; print("repeat",n); if n==3 then c.disconnect(); catfood.after(0,function() print("replacement") end) end end)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'repeat\t1\nrepeat\t2\nrepeat\t3\nreplacement\n');
    run=await create('local c=catfood.after(0.03,function() error("cancelled timer fired") end); c.disconnect(); c.disconnect(); catfood.after(0.08,function() print("cancelled") end)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'cancelled\n');
    for(const [source,message] of [
        ['catfood.after(0,function() error("timer error") end)','timer error'],
        ['catfood.every(0.01,function() while true do end end)','execution limit'],
        ['catfood.after(0,function() local data=string.rep("x",16*1024*1024) end)','memory']
    ]){run=await create(source);await until(()=>collected.get(run.id)?.state==='failed');assert(collected.get(run.id).output.includes(message),collected.get(run.id).output);}
    run=await create('catfood.after(86400,function() error("stopped timer fired") end)');run.document=serial;assert(run.running);await stop(run);
    console.log('Timer validation, asynchronous dispatch, chaining, repeat/disconnect, callback failure, and Stop passed');
    for(const source of [
        'task.spawn(1)','task.wait(-1)','task.wait(0/0)','task.wait(math.huge)','task.wait(86401)',
        'for i=1,32 do task.spawn(function() task.wait(86400) end) end'
    ]){const invalid=await create(source);assert(!invalid.ok&&!invalid.running,invalid.output);}
    run=await create('local started,finished=false,false; local t=task.spawn(function(a,b,c) assert(a==1 and b==nil and c==3); started=true; local elapsed=task.wait(0.03); assert(elapsed>=0.03); print("child done"); finished=true end,1,nil,3); assert(type(t)=="thread" and coroutine.status(t)=="suspended" and not started); print("main started"); local elapsed=task.wait(0.06); assert(elapsed>=0.06); while not finished do task.wait() end; print("main done")');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(run.output+collected.get(run.id).output,'main started\nchild done\nmain done\n');
    run=await create('task.spawn(function() task.wait(); print(mc.in_world(),mc.health()) end)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,menu?'false\tnil\n':'true\t18.5\n');
    run=await create('local ok,value=pcall(function() task.wait(); task.wait(0.01); return 7 end); assert(ok and value==7); local ok2,err=xpcall(function() task.wait(); error("after wait") end,function(e) return "caught:"..e end); assert(not ok2 and err:find("caught:")); print("yieldable pcall")');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'yieldable pcall\n');
    run=await create('local old=tostring; tostring=function() task.wait(10) end; local ok,err=pcall(print,1); tostring=old; assert(not ok and err:find("non%-yieldable")); local co=coroutine.create(function() task.wait() end); local resumed,message=coroutine.resume(co); assert(not resumed and message:find("requires the main task")); task.wait(); print("boundary recovery")');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'boundary recovery\n');
    run=await create('local count=0; local function step() count=count+1; if count<40 then task.spawn(step) else print("task chain",count) end end; task.spawn(step)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'task chain\t40\n');
    run=await create('local t=task.spawn(function() print("owned task") end); local ok,err=pcall(coroutine.resume,t); assert(not ok and err:find("scheduler"))');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'owned task\n');
    run=await create('catfood.after(0,function() task.spawn(function() task.wait(); print("callback task") end) end)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'callback task\n');
    for(const [source,message] of [
        ['task.spawn(function() task.wait(); error("task error") end)','task error'],
        ['task.spawn(function() task.wait(); while true do end end)','execution limit'],
        ['task.spawn(function() task.wait(); while true do pcall(function() while true do end end) end end)','execution limit'],
        ['task.spawn(function() task.wait(); local data=string.rep("x",16*1024*1024) end)','memory'],
        ['catfood.after(0,function() task.wait() end)','callbacks must use task.spawn'],
        ['coroutine.yield()','must yield using task.wait']
    ]){run=await create(source);if(run.running)await until(()=>collected.get(run.id)?.state==='failed');const failed=run.running?collected.get(run.id):run;assert.equal(failed.state,'failed',failed.output);assert(failed.output.includes(message),failed.output);}
    run=await create('task.spawn(function() task.wait(86400); error("stopped child resumed") end); task.wait(86400); error("stopped main resumed")');run.document=serial;assert(run.running);await stop(run);
    const sleeping=await create('while true do task.wait() end');sleeping.document=serial;
    const parallel=await create('task.wait(0.03); print("other run")');await until(()=>collected.get(parallel.id)?.state==='finished');assert.equal(collected.get(parallel.id).output,'other run\n');await stop(sleeping);
    console.log('Task arguments, waits, yieldable protected calls, slot reuse, limits, failures, isolation, and Stop passed');
    for(const source of ['task.cancel(nil)','task.cancel(1)','task.cancel(coroutine.create(function() end))','catfood.on_world_join(1)','catfood.on_world_leave(false)']){
        const invalid=await create(source);assert(!invalid.ok&&!invalid.running,invalid.output);
    }
    for(const [source,expected] of [
        ['local t=task.spawn(function() error("cancelled task ran") end); assert(task.cancel(t)); assert(not task.cancel(t)); assert(not pcall(coroutine.resume,t)); print("before start")','before start'],
        ['local started=false; local t=task.spawn(function() started=true; task.wait(86400); error("cancelled wait resumed") end); task.spawn(function() task.wait(0.02); print("sibling") end); while not started do task.wait() end; assert(task.cancel(t)); print("waiting cancelled")','sibling\nwaiting cancelled'],
        ['task.cancel(coroutine.running()); error("self cancellation returned")',''],
        ['task.spawn(function() pcall(function() task.cancel(coroutine.running()) end); error("cancelled pcall resumed") end); task.wait(0.02); print("self cancelled")','self cancelled'],
        ['local main=coroutine.running(); task.spawn(function() assert(task.cancel(main)); print("main cancelled") end); task.wait(86400); error("main cancellation resumed")','main cancelled'],
        ['local done=false; local t=task.spawn(function() done=true end); while not done do task.wait() end; assert(not task.cancel(t)); print("completed cancellation")','completed cancellation'],
        ['for i=1,100 do local t=task.spawn(function() error("reused cancellation ran") end); assert(task.cancel(t)) end; task.spawn(function() print("slots reused") end)','slots reused'],
        ['catfood.after(0.03,function() print("callback survives") end); local t=task.spawn(function() task.wait(86400) end); assert(task.cancel(t)); task.spawn(function() print("sibling survives") end)','callback survives\nsibling survives'],
        ['local main=coroutine.running(); local co=coroutine.create(function() return pcall(task.cancel,main) end); local resumed,ok=coroutine.resume(co); assert(resumed and not ok); local old=tostring; tostring=function() task.cancel(coroutine.running()) end; assert(not pcall(print,1)); tostring=old; print("cancel boundary guard")','cancel boundary guard'],
        ['local t=task.spawn(function() error("quota cancellation resumed") end); local heap={}; local exhausted=false; for i=1,256 do local ok,value=pcall(string.rep,string.char(i%256),65536); if not ok then exhausted=true; break end; heap[i]=value end; assert(exhausted and task.cancel(t)); heap=nil; collectgarbage(); print("quota cancellation")','quota cancellation']
    ]){
        run=await create(source);let terminal=run,output=run.output;
        if(run.running){await until(()=>collected.get(run.id)&&!collected.get(run.id).running);terminal=collected.get(run.id);output+=terminal.output;}
        assert.equal(terminal.state,'finished',expected+': '+output);assert.equal(output.trim().split('\n').sort().join('\n'),expected,output);
    }
    console.log('Task cancellation before start, during wait, self/parent cancellation, ownership, boundaries, slot reuse, and sibling survival passed');
    for(const source of ['task.delay(-1,function() end)','task.delay(0/0,function() end)','task.delay(math.huge,function() end)','task.delay(86401,function() end)','task.delay(false,function() end)','task.delay(0,1)','for i=1,32 do task.delay(86400,function() end) end']){
        const invalid=await create(source);assert(!invalid.ok&&!invalid.running,invalid.output);
    }
    run=await create('local fired=false; local t=task.delay(0,function(a,b,c) fired=true; assert(a==1 and b==nil and c==3); task.wait(0.01); print("delayed arguments") end,1,nil,3); assert(type(t)=="thread" and coroutine.status(t)=="suspended" and not fired)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'delayed arguments\n');
    const delayedAt=Date.now();run=await create('task.delay(1.05,function() print("deadline reached") end)');
    await until(()=>collected.get(run.id)?.state==='finished');assert(Date.now()-delayedAt>=1000,'Delayed task ran immediately');assert.equal(collected.get(run.id).output,'deadline reached\n');
    const cancelledDelay=await create('local t=task.delay(86400,function() error("cancelled delay ran") end); assert(not pcall(coroutine.resume,t)); assert(task.cancel(t)); assert(not task.cancel(t))');assert(cancelledDelay.ok&&!cancelledDelay.running,cancelledDelay.output);
    run=await create('task.delay(0.01,function() task.cancel(coroutine.running()); error("delayed self cancellation returned") end)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'');
    run=await create('task.delay(0.01,function() error("delayed task failed") end)');await until(()=>collected.get(run.id)?.state==='failed');assert(collected.get(run.id).output.includes('delayed task failed'));
    run=await create('task.delay(86400,function() error("stopped delay ran") end)');run.document=serial;assert(run.running);await stop(run);
    console.log('Delayed task deadlines, arguments, yielding, cancellation, ownership, failures, limits, and Stop passed');
    const example=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../../../examples/persistent-status.lua'),'utf8');
    run=await create(example);run.document=serial;assert(run.running,run.output);await stop(run);
    if(menu){
        run=await create('catfood.on_tick(function() print("tick") end); catfood.on_key("F6",function() print("key") end)');run.document=serial;
        assert(run.running,run.output);await watch(250);assert.equal(collected.get(run.id)?.output,'');await stop(run);return;
    }
    if(stallTasks){
        const started=Date.now();const request=runtime.start({documentId:'cancel-native-wait',source:'mc.block(12,63,-8)'});
        await delay(80);await runtime.stop('cancel-native-wait');const result=await request;
        assert.equal(result.state,'stopped',result.output);assert(Date.now()-started<800,'Stop did not cancel the scheduled wait promptly');
        const limited=await create('catfood.on_tick(function() pcall(mc.block,12,63,-8) end)');
        await until(()=>collected.get(limited.id)?.state==='failed');assert(collected.get(limited.id).output.includes('execution limit'));
        console.log('Stop during a queued Minecraft query passed');return;
    }
    run=await create('local n=0; catfood.on_tick(function(tick) n=n+1; print("tick",n,tick) end)');run.document=serial;
    assert(run.running,run.output);await until(()=>collected.get(run.id)?.output.includes('tick\t3\t'));await stop(run);
    const afterStop=collected.get(run.id).output;await watch(100);assert.equal(collected.get(run.id).output,afterStop);
    run=await create('held=setmetatable({}, {__gc=function() while true do end end}); catfood.on_tick(function() end)');run.document=serial;await stop(run);
    run=await create('local n=0; local c; c=catfood.on_tick(function() n=n+1; print("disconnect",n); if n==3 then c.disconnect(); c.disconnect() end end)');
    await until(()=>collected.get(run.id)?.state==='finished');assert.equal(collected.get(run.id).output,'disconnect\t1\ndisconnect\t2\ndisconnect\t3\n');
    for(const [source,message] of [
        ['catfood.on_tick(function() error("bad callback") end)','bad callback'],
        ['catfood.on_tick(function() while true do end end)','execution limit'],
        ['catfood.on_tick(function() while true do pcall(function() while true do end end) end end)','execution limit'],
        ['catfood.on_tick(function() local data=string.rep("x",16*1024*1024) end)','memory']
    ]){run=await create(source);await until(()=>collected.get(run.id)?.state==='failed');assert(collected.get(run.id).output.includes(message),collected.get(run.id).output);}
    const executing=runtime.start({documentId:'cancel-active-lua',source:'while true do mc.health() end'});
    await delay(30);await runtime.stop('cancel-active-lua');const cancelled=await executing;
    assert(!cancelled.running&&['stopped','failed'].includes(cancelled.state));
    if(cancelled.state==='failed')assert(cancelled.output.includes('execution limit'),cancelled.output);
    console.log('Persistent state, disconnect, callback errors, infinite loops, memory quota, and active Stop passed');
    run=await create('catfood.on_tick(function() print("alive") end); catfood.on_key("F6",function() print("key") end)');run.document=serial;
    await watch(650);const keys=collected.get(run.id)?.output.match(/^key$/gm)||[];
    if(noKeyFocus||keyScreen)assert.equal(keys.length,0);else assert(keys.length>=1&&keys.length<=5,'Key callback repeated while held: '+keys.length);
    assert(collected.get(run.id).output.includes('alive'));await stop(run);
    console.log('Key edges, focus/screen gating, and keybind cleanup passed');
    const a=await create('shared="A"; catfood.on_tick(function() print(shared) end)');a.document=serial;
    const b=await create('shared="B"; catfood.on_tick(function() print(shared) end)');b.document=serial;
    await until(()=>collected.get(a.id)?.output.includes('A')&&collected.get(b.id)?.output.includes('B'));
    assert(!collected.get(a.id).output.includes('B')&&!collected.get(b.id).output.includes('A'));
    await stop(a);const before=collected.get(b.id).output.length;await until(()=>collected.get(b.id).output.length>before);
    await runtime.stopAll();await until(()=>collected.get(b.id)?.state==='stopped');assert(!runtime.hasManagedScripts());
    const slots=[];for(let i=0;i<8;i++){const result=await create('catfood.on_tick(function() end)');assert(result.running,result.output);slots.push(result);}
    const overflow=await create('catfood.on_tick(function() end)');assert(!overflow.ok&&overflow.output.includes('eight script slots'));
    if(createSibling){
        const sibling=createSibling();await sibling.describe();
        const owned=await sibling.start({documentId:'new-executor',source:'catfood.on_tick(function() end)'});assert(owned.running,owned.output);
        await sibling.stopAll();for(let i=0;i<10&&sibling.hasManagedScripts();i++)await sibling.poll();assert(!sibling.hasManagedScripts());
    }
    await runtime.stopAll();await until(()=>slots.every(item=>collected.get(item.id)?.state==='stopped'));
    const recovery=await create('print("recovered")');assert(recovery.ok&&!recovery.running&&recovery.output==='recovered\n');
    console.log('Script isolation, Stop all, slot reuse, and recovery passed');
    if(!noKeyFocus&&!keyScreen){
        run=await create('catfood.on_tick(function() end); catfood.after(86400,function() error("orphaned timer fired") end); task.spawn(function() task.wait(86400); error("orphaned task resumed") end)');assert(run.running);
        await delay(10300);await until(()=>collected.get(run.id)?.state==='stopped');
        console.log('Missing-heartbeat unload passed');
        if(exitGame){const active=await create('catfood.on_tick(function() end)');assert(active.running);await exitGame();const ended=await runtime.poll();assert(ended.some(event=>event.id===active.id&&event.reason==='process-exited'&&!event.running));assert(!runtime.hasManagedScripts());console.log('Game-exit cleanup passed');}
    }
}
module.exports={checkManaged};
