const assert=require('node:assert/strict');
async function checkScreenEvents(runtime,transition,{menu,keyScreen,stallTasks}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    if(stallTasks){await good('local ok,err=pcall(mc.screen); assert(not ok and type(err)=="string"); assert(type(mc.fps())=="number")');return;}
    await good(keyScreen?'local s=mc.screen(); assert(type(s.class_name)=="string" and s.window_id==nil)':'assert(mc.screen()==nil)');
    for(const fn of ['on_screen_change','on_container_change']){
        await good(`assert(not pcall(catfood.${fn},function() end)); assert(not pcall(catfood.${fn},false))`);
    }
    let output='';const run=await runtime.start({documentId:'screen-event-check',source:`
        local n,m=0,0
        catfood.on_screen_change(function(current,previous)
            n=n+1; print("screen",n,current and current.window_id or "none",previous and previous.window_id or "none")
            if current then current.window_id=-999 end
        end,0.02)
        catfood.on_container_change(function(current,previous)
            m=m+1; print("container",m,current and current.window_id or "none",previous and previous.window_id or "none")
            if current then current.window_id=-999 end
        end,0.02)
    `});assert(run.running,run.output);output+=run.output;
    const poll=async()=>{for(const e of await runtime.poll()){assert.notEqual(e.state,'failed',e.output);if(e.id===run.id)output+=e.output;}};
    const until=async expected=>{const end=Date.now()+3000;while(!output.includes(expected)&&Date.now()<end){await poll();await new Promise(r=>setTimeout(r,20));}assert(output.includes(expected),output+' expected '+expected);};
    await until('screen\t1\tnone\tnone');await until(menu?'container\t1\tnone\tnone':'container\t1\t7\tnone');
    if(menu){await transition('join');await until('container\t2\t7\tnone');}
    await transition('screen-open');await until('screen\t2\t7\tnone');
    await transition('slot-update');await until(`container\t${menu?3:2}\t7\t7`);
    await transition('window-update');await until('screen\t3\t8\t7');await until(`container\t${menu?4:3}\t8\t7`);
    await transition('screen-resize');await until('screen\t4\t8\t8');
    await good('local s=mc.screen();assert(s.width==300 and s.height==200)');
    await transition('screen-close');await until('screen\t5\tnone\t8');
    await runtime.stop('screen-event-check');
    console.log('Client-thread screen snapshots, initial events, item/window changes, callback mutation isolation and Stop passed');
}
module.exports={checkScreenEvents};
