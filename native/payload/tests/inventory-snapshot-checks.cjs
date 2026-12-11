const assert=require('node:assert/strict');
async function checkInventorySnapshot(runtime,{menu,stallTasks,changedPlayer,worldMode,snapshotMode,snapshotChecks,cursorMode,brokenItem,emptyHand}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    if(menu){await good('assert(mc.inventory_snapshot()==nil and mc.inventory()==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||snapshotMode&&snapshotMode!=='empty'||cursorMode==='broken'||cursorMode==='no-inventory'||brokenItem){
        await good('for _,read in ipairs({mc.inventory_snapshot,mc.inventory}) do local ok,err=pcall(read); assert(not ok and type(err)=="string"); assert(mc.health()==18.5) end');return;
    }
    if(snapshotMode==='empty'){await good('local s=mc.inventory_snapshot(); assert(s.selected_slot==0 and s.held_item==nil and s.cursor_item==nil); assert(json.encode(s.inventory)=="[]" and json.encode(s.armor)=="[]" and json.encode(mc.inventory())=="[]")');return;}
    await good(`local s=mc.inventory_snapshot(); assert(s.selected_slot==0 and #s.inventory==2 and #s.armor==3)
        assert(s.inventory[1].slot==0 and s.inventory[2].slot==35 and s.inventory[1].count==32)
        assert(s.armor[1].slot==0 and s.armor[2].slot==2 and s.armor[3].slot==3)
        ${emptyHand?'assert(s.held_item==nil)':'assert(s.held_item.count==32 and s.held_item.registry_name==s.inventory[1].registry_name)'}
        ${cursorMode==='item'?'assert(s.cursor_item.count==1)':'assert(s.cursor_item==nil)'}
        s.inventory[1].count=-1; s.selected_slot=-1; s.armor[1].registry_name="changed"
        local next=mc.inventory_snapshot(); assert(next.inventory[1].count==32 and next.selected_slot==0 and next.armor[1].registry_name~="changed")
        assert(#mc.inventory()==2)`);
    if(snapshotChecks)await good(`for i=1,10 do
        local s=mc.inventory_snapshot();local revision=s.inventory[1].damage
        for _,item in ipairs(s.inventory) do assert(item.damage==revision) end
        for _,item in ipairs(s.armor) do assert(item.damage==revision) end
        assert(s.held_item.damage==revision and s.cursor_item.damage==revision)
    end`);
    console.log('Client-thread coherent inventory/equipment/cursor snapshots, copy isolation and occupied-slot arrays passed');
}
module.exports={checkInventorySnapshot};
