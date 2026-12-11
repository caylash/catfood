const assert=require('node:assert/strict');
async function checkContainerClicks(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,clickMode,containerMode,zeroState}) {
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,bad in ipairs({-1,128,.5,0/0,math.huge,false,"bad",{}}) do assert(not pcall(mc.click_slot,bad,0)); assert(not pcall(mc.quick_move,bad,0)); assert(not pcall(mc.swap_hotbar,bad,0,0)) end; for _,bad in ipairs({-999,-1,32768,.5,0/0,math.huge,false,{}}) do assert(not pcall(mc.click_slot,7,bad)) end; for _,bad in ipairs({-1,2,.5,0/0,false,{}}) do assert(not pcall(mc.click_slot,7,0,bad)) end; for _,bad in ipairs({-1,9,.5,0/0,false,{}}) do assert(not pcall(mc.swap_hotbar,7,0,bad)) end; assert(not pcall(mc.click_slot,nil,0) and not pcall(mc.quick_move,7,nil) and not pcall(mc.swap_hotbar,7,0,nil))');
    assert.equal((await audit())[0],0);
    await good('for _,bad in ipairs({false,0,{},"","DROP","quick_move","drop\\0","collect\\0"}) do assert(not pcall(mc.click_slot,7,0,0,bad)) end; for _,action in ipairs({"pickup","drop","collect"}) do for _,bad in ipairs({-1,2,.5,0/0,math.huge,false,{}}) do assert(not pcall(mc.click_slot,7,0,bad,action)) end end');
    assert.equal((await audit())[0],0,'Invalid slot actions reached the controller');
    if(menu||noWorld||stallTasks||changedPlayer||worldMode==='changed'||clickMode||['empty','null-container'].includes(containerMode)){
        for(const fn of ['mc.click_slot(7,0)','mc.click_slot(7,0,nil,"drop")','mc.click_slot(7,0,1,"collect")','mc.quick_move(7,0)','mc.swap_hotbar(7,0,2)'])await good(`local ok,err=pcall(function() ${fn} end); assert(not ok and type(err)=="string"); assert(type(mc.fps())=="number")`);
        assert.equal((await audit())[0],0,'A rejected container action reached the controller');return;
    }
    const window=zeroState?0:7;
    await good(`assert(not pcall(mc.click_slot,${window+1},0)); assert(not pcall(mc.click_slot,${window},32767)); assert(not pcall(mc.quick_move,${window},3))`);
    assert.equal((await audit())[0],0);
    await good(`assert(mc.click_slot(${window},0)==nil)`);
    assert.deepEqual(await audit(),[1,window,0,0,0]);
    if(!zeroState)await good('assert(mc.container().slots[1].item==nil and mc.cursor_item().count==32)');
    await good(`mc.click_slot(${window},1)`);
    if(!zeroState)await good('assert(mc.container().slots[2].item.count==32 and mc.cursor_item()==nil)');
    await good(`mc.click_slot(${window},2,1)`);assert.deepEqual(await audit(),[3,window,2,1,0]);
    await good(`mc.quick_move(${window},1)`);assert.deepEqual(await audit(),[4,window,1,0,1]);
    await good(`mc.swap_hotbar(${window},2,8)`);assert.deepEqual(await audit(),[5,window,2,8,2]);
    await good(`mc.click_slot(${window},1,nil,"drop")`);assert.deepEqual(await audit(),[6,window,1,0,4]);
    if(!zeroState)await good('assert(mc.container().slots[2].item.count==31 and mc.cursor_item()==nil)');
    await good(`mc.click_slot(${window},1,0,"pickup")`);assert.deepEqual(await audit(),[7,window,1,0,0]);
    await good(`mc.click_slot(${window},2,1,"drop")`);assert.deepEqual(await audit(),[8,window,2,1,4]);
    if(!zeroState)await good('assert(mc.container().slots[3].item.count==1 and mc.cursor_item().count==31)');
    await good(`mc.click_slot(${window},1,nil,"collect")`);assert.deepEqual(await audit(),[9,window,1,0,6]);
    await good(`mc.click_slot(${window},1,1,"collect")`);assert.deepEqual(await audit(),[10,window,1,1,6]);
    await good(`mc.click_slot(${window},1,0,nil)`);assert.deepEqual(await audit(),[11,window,1,0,0]);
    await good(`mc.click_slot(${window},1,1,"drop")`);assert.deepEqual(await audit(),[12,window,1,1,4]);
    if(!zeroState)await good('assert(mc.container().slots[2].item==nil and mc.cursor_item()==nil)');
    console.log('Container pickup/drop state, collect dispatch, right click, quick move, hotbar swap and stale-target rejection passed');
}
module.exports={checkContainerClicks};
