const assert=require('node:assert/strict');
async function checkDrop(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,moreMode,keyScreen,emptyHand,snapshotMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,all in ipairs({0,1,"all",{}}) do assert(not pcall(mc.drop_item,all)) end');
    const blocked=menu||noWorld||stallTasks||changedPlayer||worldMode==='changed'||keyScreen||['broken','slot-changed','item-changed','screen-changed','no-controller','negative-count'].includes(moreMode);
    if(blocked){
        await good('local ok,err=pcall(mc.drop_item);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');assert.deepEqual(await audit(),[0,0,0]);return;
    }
    if(emptyHand||snapshotMode==='empty'||moreMode==='zero-count'){
        await good('assert(mc.drop_item()==false and mc.drop_item(false)==false and mc.drop_item(true)==false)');assert.deepEqual(await audit(),[0,0,0]);return;
    }
    await good('assert(mc.drop_item()==true)');assert.deepEqual(await audit(),[1,1,0]);
    if(moreMode==='one-count'){
        await good('assert(mc.drop_item(true)==false)');assert.deepEqual(await audit(),[1,1,0]);
    }else{
        await good('assert(mc.drop_item(true)==true)');assert.deepEqual(await audit(),[2,32,1]);
    }
    await good('assert(mc.drop_item()==false)');
    console.log('Normal held-item drop requests, single/all semantics, null player-method result, empty stacks and context rejection passed');
}
module.exports={checkDrop};
