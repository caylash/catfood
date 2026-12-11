const assert=require('node:assert/strict');
async function checkHud(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,missingHud}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    await good('for _,text in ipairs({string.char(0),string.char(255),"line1\\nline2","line1\\rline2",string.rep("x",257),string.rep("🐈",129),false,{}}) do assert(not pcall(mc.hud_message,text)) end; assert(not pcall(mc.hud_message,nil))');
    if(menu||noWorld){await good('local ok,err=pcall(mc.hud_message,"HUD recovered"); assert(not ok and err:find("player or world is unavailable",1,true))');return;}
    if(missingHud){await good('for i=1,25 do local ok,err=pcall(mc.hud_message,"HUD recovered"); assert(not ok and err:find("HUD is unavailable",1,true)); assert(mc.health()==18.5) end');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'){
        await good('local ok,err=pcall(mc.hud_message,"HUD recovered"); assert(not ok and err:find("failed or timed out",1,true)); assert(mc.health()==18.5)');return;
    }
    await good('assert(mc.hud_message("§aHUD cat 🐈")==nil); mc.hud_message(string.rep("x",256)); mc.hud_message(string.rep("🐈",128)); mc.hud_message("")');
    await good('for i=1,20 do local ok,err=pcall(mc.hud_message,"reject HUD"); assert(not ok and err:find("failed or timed out",1,true)); mc.hud_message("HUD recovered"); assert(mc.health()==18.5) end');
    const source=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../../../examples/health-hud.lua'),'utf8');
    const run=await runtime.start({documentId:'health-hud',source:source+'\ncatfood.after(0.65,function() print("HUD example checked") end)'});
    assert(run.ok&&run.running,run.output);let checked=false,stopped=false;
    const until=async predicate=>{const deadline=Date.now()+3000;while(!predicate()&&Date.now()<deadline){
        for(const event of await runtime.poll())if(event.id===run.id){
            assert(event.state!=='failed'&&event.state!=='error',event.output);
            if(event.output.includes('HUD example checked'))checked=true;
            if(event.state==='stopped')stopped=true;
        }
        await new Promise(resolve=>setTimeout(resolve,20));
    }assert(predicate(),'HUD example did not settle');};
    await until(()=>checked);await runtime.stop('health-hud');await until(()=>stopped);
    console.log('HUD client-thread writes, Unicode boundaries, clearing, validation and exception recovery passed');
}
module.exports={checkHud};
