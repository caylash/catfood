const assert=require('node:assert/strict');
async function checkPlayerActions(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,actionMode,zeroState}) {
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    assert.deepEqual((await audit()).slice(0,2),[0,0]);
    await good('for _,value in ipairs({0,1,"true",{},function() end}) do assert(not pcall(mc.set_sprinting,value)) end; assert(not pcall(mc.set_sprinting,nil))');
    if(menu||noWorld){await good('for _,fn in ipairs({mc.swing_hand,function() mc.set_sprinting(true) end}) do local ok,err=pcall(fn); assert(not ok and err:find("player or world is unavailable",1,true)) end');}
    else if(stallTasks||changedPlayer||worldMode==='changed'||actionMode){
        for(const source of ['mc.swing_hand()','mc.set_sprinting(true)'])await good(`local ok,err=pcall(function() ${source} end); assert(not ok and err:find("failed or timed out",1,true)); assert(mc.sprinting()==${!zeroState})`);
    }else{
        await good('local previous=mc.sprinting(); assert(mc.swing_hand()==nil); assert(mc.set_sprinting(false)==nil and mc.sprinting()==false); mc.set_sprinting(true); assert(mc.sprinting()==true); mc.set_sprinting(previous); assert(mc.sprinting()==previous)');
        assert.deepEqual(await audit(),[1,3,!zeroState]);
        console.log('Client-thread hand swing, boolean sprint writes, observable effects and state restoration passed');return;
    }
    assert.deepEqual((await audit()).slice(0,2),[0,0],'A rejected or stale action still executed');
    console.log('Player action validation, context guards, failures and absence of unwanted side effects passed');
}
module.exports={checkPlayerActions};
