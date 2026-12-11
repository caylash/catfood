const assert=require('node:assert/strict');
async function checkGuiType(runtime,audit,{guiTypeMode,screenMode,keyScreen,containerClose,stallTasks,inputMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    const initial={values:[0,0,-1,-1],text:''};
    await good('for _,bad in ipairs({1,false,{},string.char(0),"a\\nb",string.char(9),string.char(127),string.char(255),string.rep("x",257),string.rep("🐈",129),string.rep("x",1025)}) do assert(not pcall(mc.type_gui,bad)) end;assert(not pcall(mc.type_gui));for _,key in ipairs({1,false,{},"","return","BAD_KEY",string.rep("A",33),"A"..string.char(0)}) do assert(not pcall(mc.type_gui,"x",key)) end');
    assert.deepEqual(await audit(),initial);
    const visible=keyScreen||containerClose||screenMode==='shadowed';
    if(stallTasks||['changed','closed','resized'].includes(guiTypeMode)||visible&&['negative','negative-height','huge','huge-height'].includes(screenMode)){
        await good('local ok,err=pcall(mc.type_gui,"ab","RETURN");assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');assert.deepEqual(await audit(),initial);return;
    }
    if(!visible){await good('assert(mc.type_gui("ab","RETURN")==0 and mc.type_gui("")==0)');assert.deepEqual(await audit(),initial);return;}
    const shadow=screenMode==='shadowed';
    if(['text-changed','text-closes','text-resized','text-fails'].includes(guiTypeMode)){
        await good('local ok,err=pcall(mc.type_gui,"ab","RETURN");assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');
        assert.deepEqual(await audit(),{values:[1,shadow?1:0,0,97],text:'a'});return;
    }
    if(inputMode==='index-error'){
        await good('assert(not pcall(mc.type_gui,"","RETURN"));assert(mc.type_gui("ok")==2)');assert.deepEqual(await audit(),{values:[2,shadow?2:0,0,107],text:'ok'});return;
    }
    if(['ignored','key-closes'].includes(guiTypeMode)){
        await good('assert(mc.type_gui("abc","RETURN")==4)');assert.deepEqual(await audit(),{values:[4,shadow?4:0,28,0],text:guiTypeMode==='ignored'?'':'abc'});return;
    }
    await good('assert(mc.type_gui("Hi 🐈")==5)');assert.deepEqual(await audit(),{values:[5,shadow?5:0,0,56328],text:'Hi 🐈'});
    await good('assert(mc.type_gui("","RETURN")==1 and mc.type_gui("")==0)');assert.deepEqual(await audit(),{values:[6,shadow?6:0,28,0],text:'Hi 🐈'});
    await good('assert(mc.type_gui(string.rep("a",256))==256)');assert.deepEqual(await audit(),{values:[262,shadow?262:0,0,97],text:'Hi 🐈'+'a'.repeat(256)});
    await good('assert(mc.type_gui(string.rep("🐈",128))==256)');assert.deepEqual(await audit(),{values:[518,shadow?518:0,0,56328],text:'Hi 🐈'+'a'.repeat(256)+'🐈'.repeat(128)});
    await good('assert(mc.type_gui("","ESCAPE")==1 and mc.screen()==nil)');
    console.log('GUI Unicode text, optional named key, UTF-16 limits, dispatch counts, ignored input, context guards and mod callbacks passed');
}
module.exports={checkGuiType};
