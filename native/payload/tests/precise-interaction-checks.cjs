const assert=require('node:assert/strict');
async function checkPrecise(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,moreMode,keyScreen,targetMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    assert.deepEqual(await audit(),[0,0]);
    const afterCallback=moreMode.startsWith('at-')&&moreMode!=='at-handled';
    const blocked=menu||noWorld||stallTasks||changedPlayer||worldMode==='changed'||keyScreen||afterCallback||['broken','slot-changed','item-changed','target-changed','entity-changed','screen-changed','no-controller','hit-changed','bad-hit','missing-hit'].includes(moreMode)||['broken','non-finite','bad-bounds'].includes(targetMode);
    if(blocked){
        await good('local ok,err=pcall(mc.interact_entity);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');
        assert.deepEqual(await audit(),[afterCallback?1:0,0]);return;
    }
    if(['far','edge'].includes(moreMode)||['none','block','miss','null-entity','dead','other-world','self'].includes(targetMode)){
        await good('assert(mc.interact_entity()==false)');assert.deepEqual(await audit(),[0,0]);return;
    }
    await good(`assert(mc.interact_entity()==${moreMode!=='declined'})`);
    assert.deepEqual(await audit(),[1,moreMode==='at-handled'?0:1]);
    console.log('Precise entity interaction, handled-hit short circuit, generic fallback and callback context checks passed');
}
module.exports={checkPrecise};
