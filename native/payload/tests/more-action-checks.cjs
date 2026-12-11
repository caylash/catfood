const assert=require('node:assert/strict');
async function checkMoreActions(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,moreMode,keyScreen,targetMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    const blocked=menu||noWorld||stallTasks||changedPlayer||worldMode==='changed'||['broken','slot-changed','item-changed','no-controller'].includes(moreMode);
    if(blocked){
        await good('for _,fn in ipairs({mc.stop_using_item,mc.interact_entity,mc.open_inventory}) do local ok,err=pcall(fn); assert(not ok and type(err)=="string"); assert(type(mc.fps())=="number") end');
        assert.deepEqual(await audit(),[0,0,0]);return;
    }
    await good('assert(mc.stop_using_item()==nil and mc.using_item()==false)');assert.deepEqual(await audit(),[1,0,0]);
    if(keyScreen||moreMode==='screen-changed'){
        await good('assert(not pcall(mc.interact_entity)); assert(not pcall(mc.open_inventory)); assert(mc.screen_open())');
        assert.deepEqual(await audit(),[1,0,0]);return;
    }
    const rejected=['target-changed','entity-changed'].includes(moreMode)||['non-finite','bad-bounds'].includes(targetMode);
    const target=!['none','block','miss','null-entity','dead','other-world','self'].includes(targetMode);
    const invoked=target&&!rejected&&!['far','edge'].includes(moreMode);
    if(rejected)await good('local ok,err=pcall(mc.interact_entity); assert(not ok and type(err)=="string"); assert(mc.health()==18.5)');
    else await good(`assert(mc.interact_entity()==${invoked&&moreMode!=='declined'})`);
    assert.deepEqual(await audit(),[1,invoked?1:0,0]);
    await good('assert(mc.open_inventory()==nil); assert(mc.screen_open() and mc.screen().window_id==0); assert(not pcall(mc.open_inventory)); assert(mc.stop_using_item()==nil)');
    assert.deepEqual(await audit(),[2,invoked?1:0,1]);
    console.log('Normal release-use/entity interaction/inventory opening, GUI handling, reach limits, stale-target guards and side effects passed');
}
module.exports={checkMoreActions};
