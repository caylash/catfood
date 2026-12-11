const assert=require('node:assert/strict');
async function checkContainerClose(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,closeMode,cursorMode,containerMode,zeroState}) {
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,bad in ipairs({-1,128,.5,0/0,math.huge,false,"bad",{}}) do assert(not pcall(mc.close_container,bad)) end; assert(not pcall(mc.close_container,nil))');
    assert.deepEqual(await audit(),[0,-1]);
    const rejected=menu||noWorld||stallTasks||changedPlayer||worldMode==='changed'||closeMode&&closeMode!=='shadowed'||cursorMode||containerMode==='null-container';
    const window=zeroState?0:7;
    if(rejected){
        const reason={broken:'Fixture container close failed','no-screen':'active screen does not belong','other-screen':'active screen does not belong','wrong-container':'active screen does not belong','screen-changed':'screen changed','container-changed':'container changed','window-changed':'window does not match','cursor-changed':'Place the cursor item'}[closeMode]||({item:'Place the cursor item','no-inventory':'inventory is unavailable',broken:'Fixture cursor read failed'}[cursorMode]);
        await good(`local ok,err=pcall(mc.close_container,${window}); assert(not ok and type(err)=="string"); ${reason?'assert(err:find('+JSON.stringify(reason)+',1,true),err);':''} assert(type(mc.fps())=="number")`);
        if(cursorMode==='item'||closeMode==='cursor-changed')await good('assert(mc.cursor_item()~=nil,"Closing discarded the cursor item")');
        assert.deepEqual(await audit(),[0,-1],'A rejected container close reached Minecraft');return;
    }
    await good(`assert(not pcall(mc.close_container,${window+1})); assert(mc.screen_open())`);
    assert.deepEqual(await audit(),[0,-1]);
    await good(`assert(mc.close_container(${window})==nil); assert(not mc.screen_open()); assert(mc.container().window_id==0); assert(mc.cursor_item()==nil)`);
    assert.deepEqual(await audit(),[1,window]);
    await good('assert(not pcall(mc.close_container,0)); assert(type(mc.health())=="number")');
    assert.deepEqual(await audit(),[1,window],'Repeated close ran after the container screen was closed');
    console.log('Container close side effects, empty cursor, window identity, screen identity and repeated-close rejection passed');
}
module.exports={checkContainerClose};
