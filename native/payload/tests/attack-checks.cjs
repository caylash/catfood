const assert=require('node:assert/strict');
async function checkAttack(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,moreMode,keyScreen,targetMode,actionMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    const blocked=menu||noWorld||stallTasks||changedPlayer||worldMode==='changed'||keyScreen||['slot-changed','item-changed','target-changed','entity-changed','screen-changed','no-controller'].includes(moreMode)||['non-finite','bad-bounds','broken'].includes(targetMode)||actionMode==='broken';
    if(blocked){
        await good('local ok,err=pcall(mc.attack_entity);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');
        assert.deepEqual(await audit(),[0,0]);return;
    }
    const target=!['none','block','miss','null-entity','dead','other-world','self'].includes(targetMode)&&!['far','edge'].includes(moreMode);
    if(target&&(moreMode==='broken'||moreMode.startsWith('swing-'))){
        await good('local ok,err=pcall(mc.attack_entity);assert(not ok and type(err)=="string");assert(mc.health()==18.5)');
        assert.deepEqual(await audit(),[0,1]);return;
    }
    await good(`assert(mc.attack_entity()==${target})`);assert.deepEqual(await audit(),target?[1,1]:[0,0]);
    await good(`assert(mc.attack_entity()==${target})`);assert.deepEqual(await audit(),target?[2,2]:[0,0]);
    console.log('Normal controller attacks, hand animation order, captured context, reach and rejection without side effects passed');
}
module.exports={checkAttack};
