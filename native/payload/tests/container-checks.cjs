const assert=require('node:assert/strict');
async function checkContainer(runtime,{menu,noWorld,zeroState,stallTasks,changedPlayer,worldMode,containerMode}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    if(menu||noWorld||containerMode==='null-container'){await good('assert(mc.container()==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||['huge','duplicate','negative-slot','negative-window','null-slot','negative-count','bad-name','broken'].includes(containerMode)){
        const count=stallTasks||changedPlayer||worldMode==='changed'?1:20;
        await good(`for i=1,${count} do local ok,err=pcall(mc.container); assert(not ok and type(err)=="string"); assert(mc.health()==18.5) end`);return;
    }
    if(containerMode==='empty'){await good('local c=mc.container(); assert(c.window_id==7 and #c.slots==0 and json.encode(c.slots)=="[]")');return;}
    if(containerMode==='dense'){
        await good('for i=1,5 do local c=mc.container(); assert(#c.slots==128); for j,slot in ipairs(c.slots) do assert(slot.slot==j-1 and slot.item.count==32 and slot.item.max_stack==64) end end');return;
    }
    if(zeroState){await good('local c=mc.container(); assert(c.window_id==0 and #c.slots==3); for _,slot in ipairs(c.slots) do assert(slot.item==nil) end; assert(c.slots[1].slot==0)');return;}
    await good('local c=mc.container(); assert(c.window_id==7 and #c.slots==3); assert(c.slots[1].slot==0 and c.slots[2].slot==5 and c.slots[3].slot==9); local first=c.slots[1].item; assert(first.name=="Test 🐈" and first.count==32 and first.damage==7 and first.max_stack==64 and first.max_damage==0 and first.damageable==false and first.durability==nil); assert(c.slots[2].item==nil); local tool=c.slots[3].item; assert(tool.count==1 and tool.damage==17 and tool.max_damage==250 and tool.damageable==true and tool.durability==233); first.count=-1; assert(mc.container().slots[1].item.count==32); local decoded=json.decode(json.encode(c)); assert(decoded.slots[2].slot==5 and decoded.slots[2].item==nil and decoded.slots[3].item.durability==233)');
    console.log('Container window, actual slot IDs, empty slots, item metadata, durability and copy isolation passed');
}
module.exports={checkContainer};
