const assert=require('node:assert/strict');
async function checkScreenInfo(runtime,{screenMode,keyScreen,containerClose,closeMode,stallTasks}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    const visible=keyScreen||screenMode==='shadowed'||containerClose&&closeMode!=='no-screen';
    if(stallTasks||visible&&['negative','negative-height','huge','huge-height'].includes(screenMode)){
        await good('local ok,err=pcall(mc.screen);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;
    }
    if(!visible){await good('assert(mc.screen()==nil)');return;}
    const width=screenMode==='zero'?0:427,height=screenMode==='zero'?0:240;
    const hasWindow=containerClose&&!['no-screen','other-screen'].includes(closeMode);
    await good(`local s=mc.screen();assert(type(s.class_name)=="string" and s.width==${width} and s.height==${height});assert(s.window_id==${hasWindow?7:'nil'});s.width=-1;assert(mc.screen().width==${width});assert(json.decode(json.encode(mc.screen())).height==${height})`);
    console.log('Copied scaled GUI dimensions, menu support, canonical shadow fields, containers and copy isolation passed');
}
module.exports={checkScreenInfo};
