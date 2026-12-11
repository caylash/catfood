const assert=require('node:assert/strict');
async function checkBlockEntity(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,tileMode,nbtMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,p in ipairs({{-30000001,0,0},{30000000,0,0},{0,-1,0},{0,256,0},{0,0,30000000},{.5,0,0},{0,0/0,0},{0,0,math.huge}}) do assert(not pcall(mc.block_entity,unpack(p))) end; for _,flag in ipairs({0,"true",{}}) do assert(not pcall(mc.block_entity,12,63,-8,flag)) end');
    if(menu||noWorld||worldMode==='unloaded'){
        await good('assert(mc.block_entity(12,63,-8)==nil and mc.block_entity(12,63,-8,true)==nil)');return;
    }
    if(stallTasks||changedPlayer||worldMode==='changed'||['bad-id','empty-id','control-id','unicode-id','long-id','broken-map','broken'].includes(tileMode)){
        await good('local ok,err=pcall(mc.block_entity,12,63,-8);assert(not ok and type(err)=="string");assert(mc.health()==18.5)');return;
    }
    if(['none','invalid','wrong-world','null-world','wrong-position','null-position'].includes(tileMode)){
        await good('assert(mc.block_entity(12,63,-8)==nil and mc.block_entity(12,63,-8,true)==nil)');return;
    }
    await good('assert(mc.block_entity(999,63,-8,true)==nil and mc.block_entity(12,0,-8,true)==nil)');
    const label=tileMode==='modded'?'catfoodtest:machine':tileMode==='shadowed'?'catfoodtest:shadow':'Chest';
    await good(`local t=mc.block_entity(12,63,-8);assert(t.x==12 and t.y==63 and t.z==-8 and type(t.class_name)=="string")
        assert(t.type_id==${tileMode==='unregistered'?'nil':JSON.stringify(label)} and t.nbt==nil)
        assert(mc.block_entity(12,63,-8,false).nbt==nil)`);
    if(tileMode==='unregistered'||['broken-write','replaced','invalidated','moved','world-changed','player-changed'].includes(tileMode)||nbtMode&&!['full','empty'].includes(nbtMode)){
        await good('local ok,err=pcall(mc.block_entity,12,63,-8,true);assert(not ok and type(err)=="string");assert(mc.health()==18.5)');return;
    }
    await good(`local t=mc.block_entity(12,63,-8,true);assert(t.type_id==${JSON.stringify(label)} and t.nbt.type=="compound")
        assert(minecraft.nbt_get(t.nbt,{"id"}).value==t.type_id)
        assert(t.nbt.value.x.value==12 and t.nbt.value.y.value==63 and t.nbt.value.z.value==-8)
        assert(json.encode(t.nbt.value.Items.value)=="[]")
        ${tileMode==='modded'?'assert(minecraft.nbt_get(t.nbt,{"Energy"}).value=="1234567890123456789")':''}
        ${nbtMode==='full'?'assert(minecraft.nbt_get(t.nbt,{"long"}).value=="9223372036854775807" and minecraft.nbt_get(t.nbt,{"ench",1,"lvl"}).value==5)':''}
        t.nbt.value.id.value="changed";t.x=-1
        local fresh=mc.block_entity(12,63,-8,true);assert(fresh.x==12 and fresh.nbt.value.id.value==fresh.type_id)
        assert(type(json.encode(fresh))=="string")`);
    console.log('Block entity identity, client-thread lookup, optional shared typed NBT, mod subclasses and copy isolation passed');
}
module.exports={checkBlockEntity};
