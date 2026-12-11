const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkScriptScenarios(runtime,audit,{menu,noWorld,noKeyFocus,keyScreen,moreMode,actionMode,nbtMode}){
    const root=path.resolve(__dirname,'../../..');
    const blocked=menu||noWorld||noKeyFocus||keyScreen;
    const requireHold=process.argv.includes('--script-hold');
    const butterfly=process.argv.includes('--script-butterfly');
    let serial=0;
    async function runExample(file,config){
        const documentId='script-scenario-'+(++serial);
        const source='local finish;local register=catfood.on_key;catfood.on_key=function(key,callback) if key=="F9" then finish=callback end;return register(key,callback) end;mc.window_focused=function() return true end;'+config+'\n'+fs.readFileSync(path.join(root,'examples',file),'utf8')+'\ncatfood.after(0.65,function() finish() end)';
        const run=await runtime.start({documentId,source});assert(run.ok,JSON.stringify(run));
        let output=run.output||'';const deadline=Date.now()+5000;
        try{
            while(Date.now()<deadline){
                for(const event of await runtime.poll()){
                    if(event.id!==run.id)continue;output+=event.output;
                    if(!event.running){assert.equal(event.state,'finished',output);return output;}
                }
                await delay(20);
            }
            throw Error('Example did not finish: '+output);
        }finally{await runtime.stop(documentId);}
    }
    const before=await audit();
    const clickOutput=await runExample('autoclicker.lua',`AUTOCLICKER_CONFIG={cps=8,require_hold=${requireHold},swing_empty=false,mode="${butterfly?'butterfly':'default'}",double_click_rate=100}`);
    const after=await audit();
    if(blocked||requireHold||moreMode==='broken'||actionMode==='broken')assert.equal(after[0],before[0],clickOutput);
    else assert(after[0]>before[0],'Real controller attack was not called: '+clickOutput);
    if(moreMode==='broken'||actionMode==='broken')assert(clickOutput.includes('Autoclicker action failed:'),clickOutput);
    else assert(clickOutput.includes('Autoclicker stopped'),clickOutput);
    await delay(180);assert.deepEqual(await audit(),after,'Stopped clicker kept calling the controller');
    const guardianOutput=await runExample('hotbar-guardian.lua','');
    const shouldSwitch=!blocked&&nbtMode!=='broken'&&nbtMode!=='full';
    const check=await runtime.execute(`assert(mc.selected_slot()==${menu?'nil':shouldSwitch?1:0});print("selection verified")`);
    assert(check.ok,check.output);
    if(shouldSwitch)assert(guardianOutput.includes('Selected slot 2:'),guardianOutput);
    if(nbtMode==='broken'&&!blocked)assert(guardianOutput.includes('Hotbar guardian failed:'),guardianOutput);
    if(nbtMode==='full'&&!blocked)assert(guardianOutput.includes('different custom NBT'),guardianOutput);
    console.log('Actual clicker/guardian chunks passed mapped controller delivery, typed NBT, slot selection, context gates and owned cleanup');
}
module.exports={checkScriptScenarios};
