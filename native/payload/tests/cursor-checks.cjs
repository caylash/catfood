const assert=require('node:assert/strict');
async function checkCursor(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,cursorMode}) {
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    if(menu||noWorld){await good('assert(mc.cursor_item()==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||['broken','bad-name','negative-count','bad-durability','no-inventory'].includes(cursorMode)){
        const count=stallTasks||changedPlayer||worldMode==='changed'?1:20;
        await good(`for i=1,${count} do local ok,err=pcall(mc.cursor_item); assert(not ok and type(err)=="string"); assert(mc.health()==18.5) end`);return;
    }
    if(!cursorMode){await good('assert(mc.cursor_item()==nil)');return;}
    await good(cursorMode==='stack'
        ? 'local item=mc.cursor_item(); assert(item.name=="Test 🐈" and item.count==32 and item.damage==7 and item.max_stack==64 and item.max_damage==0 and item.damageable==false and item.durability==nil); item.count=-1; assert(mc.cursor_item().count==32)'
        : 'local item=mc.cursor_item(); assert(item.name=="Test 🐈" and item.count==1 and item.damage==17 and item.max_stack==1 and item.max_damage==250 and item.damageable==true and item.durability==233); item.damage=-1; assert(mc.cursor_item().damage==17); assert(json.decode(json.encode(mc.cursor_item())).durability==233)');
    console.log('Cursor stack client-thread snapshots, empty states, metadata, durability and copy isolation passed');
}
module.exports={checkCursor};
