const assert=require('node:assert/strict');
async function checkBlockEntities(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,tileMode,tileListMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,radius in ipairs({0,-1,129,math.huge,0/0,false,{}}) do assert(not pcall(mc.block_entities,radius)) end');
    if(menu||noWorld){await good('assert(mc.block_entities()==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||['huge','broken','bad-entry'].includes(tileListMode)||['bad-id','empty-id','control-id','unicode-id','long-id','broken-map','broken'].includes(tileMode)){
        await good('local ok,err=pcall(mc.block_entities);assert(not ok and type(err)=="string");assert(mc.health()==18.5)');return;
    }
    if(worldMode==='unloaded'||['empty','stale'].includes(tileListMode)||['none','invalid','wrong-world','null-world','wrong-position','null-position'].includes(tileMode)){
        await good('assert(json.encode(mc.block_entities())=="[]")');return;
    }
    const dense=tileListMode==='dense';
    await good(`local tiles=mc.block_entities();assert(#tiles==${dense?128:3})
        local seen={};local last=-1
        for _,tile in ipairs(tiles) do
            assert(tile.distance>=last and tile.distance<=64 and tile.nbt==nil and type(tile.class_name)=="string");last=tile.distance
            local key=tile.x..","..tile.y..","..tile.z;assert(not seen[key]);seen[key]=true
            ${tileMode==='unregistered'?'assert(tile.type_id==nil)':`assert(tile.type_id==${JSON.stringify(tileMode==='modded'?'catfoodtest:machine':tileMode==='shadowed'?'catfoodtest:shadow':'Chest')})`}
            local one=mc.block_entity(tile.x,tile.y,tile.z);assert(one.class_name==tile.class_name and one.type_id==tile.type_id)
        end
        assert(tiles[1].x==12 and tiles[1].y==63 and tiles[1].z==-8)
        ${dense?'':'assert(tiles[2].x==11 and tiles[3].x==13);assert(#mc.block_entities(128)==4)'}
        assert(json.encode(mc.block_entities(.1))=="[]")
        tiles[1].x=-1;tiles[1].type_id="changed";assert(mc.block_entities()[1].x==12 and mc.block_entities()[1].type_id~="changed")`);
    console.log('Nearest loaded block entities, center distances, stable ties, deduplication, shared metadata and copy isolation passed');
}
module.exports={checkBlockEntities};
