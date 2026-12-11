const assert=require('node:assert/strict');
async function checkItemIdentity(runtime,{menu,noWorld,itemMode}) {
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    if(menu){await good('assert(mc.held_item()==nil and mc.inventory()==nil and mc.armor_slot(0)==nil and mc.cursor_item()==nil and mc.container()==nil)');return;}
    if(itemMode&&itemMode!=='modded'){
        await good('for _,read in ipairs({mc.held_item,function() return mc.inventory_slot(0) end,function() return mc.armor_slot(0) end,mc.container,mc.cursor_item}) do local ok,err=pcall(read); assert(not ok and type(err)=="string"); assert(mc.health()==18.5) end');return;
    }
    const modded=itemMode==='modded';
    await good(`local function check(item,durable)
        assert(item and item.id==(${modded?'durable and 12001 or 12000':'264'}))
        assert(item.registry_name==(${modded?'durable and "catfoodtest:custom_tool" or "catfoodtest:custom_gem"':'"minecraft:diamond"'}))
        assert(item.name=="Test 🐈")
    end
    check(mc.held_item(),false); check(mc.inventory_slot(0),false); check(mc.inventory_slot(35),true)
    check(mc.inventory()[1],false); check(mc.armor_slot(0),true); check(mc.player().held_item,false)
    ${noWorld?'assert(mc.container()==nil and mc.cursor_item()==nil)':'check(mc.container().slots[1].item,false); check(mc.container().slots[3].item,true); check(mc.cursor_item(),true)'}
    local copied=mc.held_item(); copied.registry_name="changed"; assert(mc.held_item().registry_name~=copied.registry_name)
    assert(json.decode(json.encode(mc.held_item())).id==mc.held_item().id)`);
    console.log('Runtime registry IDs, namespaced mod items, inherited item types and item snapshot identity checks passed');
}
module.exports={checkItemIdentity};
