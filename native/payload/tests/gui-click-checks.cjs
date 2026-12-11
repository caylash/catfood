const assert=require('node:assert/strict');
async function checkGuiClick(runtime,audit,{guiClickMode,screenMode,keyScreen,containerClose,stallTasks}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    const initial=[0,0,0,0,0,-1,-1,-1];
    await good('for _,bad in ipairs({-1,32769,.5,math.huge,0/0,"bad",false,{}}) do assert(not pcall(mc.click_gui,bad,25));assert(not pcall(mc.click_gui,25,bad)) end;for _,bad in ipairs({-1,16,.5,math.huge,0/0,"bad",false,{}}) do assert(not pcall(mc.click_gui,25,25,bad)) end;assert(not pcall(mc.click_gui));assert(not pcall(mc.click_gui,25))');
    assert.deepEqual(await audit(),initial);
    const visible=keyScreen||containerClose||screenMode==='shadowed';
    const blocked=stallTasks||['changed','closed','resized'].includes(guiClickMode)||visible&&['negative','negative-height','huge','huge-height'].includes(screenMode);
    if(blocked){await good('local ok,err=pcall(mc.click_gui,25,25);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');assert.deepEqual(await audit(),initial);return;}
    if(!visible||screenMode==='zero'){await good('assert(mc.click_gui(25,25)==false)');assert.deepEqual(await audit(),initial);return;}
    const shadow=screenMode==='shadowed';
    if(['press-fails','release-fails','both-fail'].includes(guiClickMode)){
        await good('local ok,err=pcall(mc.click_gui,25,25);assert(not ok and type(err)=="string");'+(guiClickMode==='both-fail'?'assert(err:find("Fixture GUI press failed",1,true));':'')+'assert(type(mc.fps())=="number")');
        assert.deepEqual(await audit(),[1,1,guiClickMode==='release-fails'?1:0,0,shadow?2:0,25,25,0]);return;
    }
    if(['press-changed','press-closes'].includes(guiClickMode)){
        await good('assert(mc.click_gui(25,25)==true)');assert.deepEqual(await audit(),[1,0,0,0,shadow?1:0,25,25,0]);return;
    }
    await good('assert(mc.click_gui(427,0)==false and mc.click_gui(0,240)==false and mc.click_gui(32768,32768)==false)');assert.deepEqual(await audit(),initial);
    const clicks=[[25,25,0],[25,55,0],[25,25,1],[300,150,0],[25,25,15],[0,85,0]];
    for(let i=0;i<clicks.length;i++){
        const [x,y,button]=clicks[i];await good(`assert(mc.click_gui(${x},${y}${i===0?'':','+button})==true)`);
        assert.deepEqual(await audit(),[i+1,i+1,1,0,shadow?(i+1)*2:0,x,y,button]);
    }
    console.log('GUI press/release dispatch, scaled coordinates, menu/mod overrides, disabled/hidden buttons, request results and cleanup passed');
}
module.exports={checkGuiClick};
