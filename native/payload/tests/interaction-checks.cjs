const assert=require('node:assert/strict');
async function checkInteractions(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,interactionMode,emptyHand,keyScreen,targetMode}) {
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    const blocked=menu||noWorld||stallTasks||changedPlayer||worldMode==='changed'||keyScreen||['broken','slot-changed','item-changed'].includes(interactionMode);
    if(blocked){
        await good('for _,fn in ipairs({mc.use_item,mc.interact_block}) do local ok,err=pcall(fn); assert(not ok and type(err)=="string"); assert(type(mc.fps())=="number") end');
        assert.deepEqual(await audit(),[0,0]);return;
    }
    await good(`assert(mc.use_item()==${!emptyHand&&interactionMode!=='declined'})`);
    const uses=emptyHand?0:1;
    assert.deepEqual(await audit(),[uses,0]);
    if(['target-changed','non-finite'].includes(interactionMode)){
        await good('local ok,err=pcall(mc.interact_block); assert(not ok and type(err)=="string"); assert(mc.health()==18.5)');
        assert.deepEqual(await audit(),[uses,0]);return;
    }
    const block=targetMode==='block'&&interactionMode!=='far'&&worldMode!=='unloaded';
    await good(`assert(mc.interact_block()==${block&&interactionMode!=='declined'})`);
    assert.deepEqual(await audit(),[uses,block?1:0]);
    console.log('Normal item/block interaction dispatch, return values, stale contexts, target identity and reach checks passed');
}
module.exports={checkInteractions};
