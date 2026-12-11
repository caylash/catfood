const assert=require('node:assert/strict');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkMouse(runtime,{menu,noKeyFocus,keyScreen,heldMouse,brokenMouse,managed,inputMode,noWorld}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    await good('for _,button in ipairs({-1,16,.5,math.huge,0/0,false,"bad",{}}) do assert(not pcall(mc.mouse_down,button)) end; assert(not pcall(mc.mouse_down,nil)); assert(not pcall(catfood.on_mouse,2,function() end))');
    const blocked=menu||noKeyFocus||keyScreen;
    if(brokenMouse&&!blocked){await good('for i=1,20 do local ok,err=pcall(mc.mouse_down,2); assert(not ok and err:find("Fixture mouse failed",1,true)); assert(type(mc.fps())=="number") end');}
    else if(!managed||blocked){await good(`for i=1,20 do assert(mc.mouse_down(2)==${heldMouse&&!blocked}); assert(mc.mouse_down(0)==false and mc.mouse_down(15)==false) end`);}
    else await good('assert(type(mc.mouse_down(2))=="boolean" and mc.mouse_down(0)==false and mc.mouse_down(15)==false)');
    const events=new Map();let serial=0;
    const poll=async()=>{for(const e of await runtime.poll()){const old=events.get(e.id);events.set(e.id,{...e,output:(old?.output||'')+e.output});}};
    const until=async predicate=>{const end=Date.now()+3500;while(!predicate()&&Date.now()<end){await poll();await delay(20);}assert(predicate(),'Mouse script did not settle: '+JSON.stringify([...events.values()]));};
    const start=async source=>{const documentId='mouse-'+(++serial),run=await runtime.start({documentId,source});assert(run.ok,run.output);events.set(run.id,run);return {...run,documentId};};
    const stop=async run=>{await runtime.stop(run.documentId);await until(()=>events.get(run.id)?.state==='stopped');};
    const invalid=await runtime.start({documentId:'bad-mouse',source:'for _,b in ipairs({-1,16,.5,math.huge,0/0,false,"bad",{}}) do assert(not pcall(catfood.on_mouse,b,function() end)) end; assert(not pcall(catfood.on_mouse,nil,function() end)); assert(not pcall(catfood.on_mouse,2,false))'});assert(invalid.ok&&!invalid.running,invalid.output);
    const full=await runtime.start({documentId:'full-mouse',source:'for i=1,33 do catfood.on_mouse(2,function() end) end'});assert(!full.ok&&!full.running&&full.output.includes('at most 32'),full.output);
    if(brokenMouse&&!blocked){
        const run=await start('catfood.on_mouse(2,function() error("bad mouse callback ran") end)');
        await until(()=>events.get(run.id)?.state==='failed');assert(events.get(run.id).output.includes('Fixture mouse failed'),events.get(run.id).output);return;
    }
    if(blocked||heldMouse||!managed){
        const run=await start('catfood.on_mouse(2,function() print("unexpected edge") end); catfood.on_mouse(15,function() print("unexpected button") end)');
        const end=Date.now()+250;while(Date.now()<end){await poll();await delay(20);}assert.equal(events.get(run.id).output,'');await stop(run);
    }else{
        let run=await start('local n=0; local c; c=catfood.on_mouse(2,function() n=n+1; print("mouse",n); if n==2 then c.disconnect(); c.disconnect() end end)');
        await until(()=>events.get(run.id)?.state==='finished');assert(events.get(run.id).output.includes('mouse\t2\n'));
        if(!inputMode){
            run=await start('local k,m; local key,mouse=false,false; local function done() if key and mouse then k.disconnect(); m.disconnect() end end; k=catfood.on_key("F6",function() key=true; print("keyboard edge"); done() end); m=catfood.on_mouse(2,function() mouse=true; print("mouse edge"); done() end)');
            await until(()=>events.get(run.id)?.state==='finished');assert(events.get(run.id).output.includes('keyboard edge')&&events.get(run.id).output.includes('mouse edge'));
        }
    }
    if(!blocked&&!brokenMouse&&!noWorld){
        const source=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../../../examples/mouse-mob-esp.lua'),'utf8');
        const run=await start(source+'\ncatfood.after(0.25,function() print("mouse example checked") end)');
        await until(()=>events.get(run.id)?.output.includes('mouse example checked'));await stop(run);
    }
    console.log('Mouse polling, held-state suppression, focus/screen guards, edges, disconnect, mixed keys, limits and Stop passed');
}
module.exports={checkMouse};
