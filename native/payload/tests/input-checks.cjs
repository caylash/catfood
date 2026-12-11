const assert=require('node:assert/strict');
async function checkInput(runtime,{menu,noKeyFocus,keyScreen,heldKeys,inputMode}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    await good(`assert(mc.game_focused()==${!noKeyFocus} and mc.screen_open()==${keyScreen})`);
    await good('for _,name in ipairs({"","f6","A B","A\\0B",string.rep("A",33),"NO_SUCH_KEY"}) do assert(not pcall(mc.key_down,name)) end; assert(not pcall(mc.key_down,nil)); assert(not pcall(mc.key_down,{}))');
    if(inputMode){
        await good('for i=1,50 do local ok,err=pcall(mc.key_down,"A"); assert(not ok and type(err)=="string"); assert(type(mc.fps())=="number" and mc.screen_open()==false) end');
        return;
    }
    const expected=heldKeys&&!menu&&!noKeyFocus&&!keyScreen;
    await good(`for i=1,50 do assert(mc.key_down("A")==${expected} and mc.key_down("F6")==${expected}) end`);
    const source=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../../../examples/hold-mob-esp.lua'),'utf8');
    const run=await runtime.start({documentId:'hold-esp',source:source+'\ncatfood.after(0.14,function() print("hold example checked") end)'});
    assert(run.ok&&run.running,run.output);
    let checked=false,stopped=false;
    const poll=async()=>{for(const event of await runtime.poll()){
        if(event.id!==run.id)continue;
        assert(event.state!=='failed'&&event.state!=='error',event.output);
        if(event.output.includes('hold example checked'))checked=true;
        if(event.state==='stopped')stopped=true;
    }};
    const until=async predicate=>{const deadline=Date.now()+3000;while(!predicate()&&Date.now()<deadline){await poll();await new Promise(resolve=>setTimeout(resolve,20));}assert(predicate(),'Held ESP example did not settle');};
    await until(()=>checked);await runtime.stop('hold-esp');await until(()=>stopped);
    console.log('Client focus, screen, held-key gating, validation and repeat reads passed');
}
module.exports={checkInput};
