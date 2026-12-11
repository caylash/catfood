const assert=require('node:assert/strict');
async function checkBlocks(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,propertyMode,typeMode}){
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    await good('for _,bad in ipairs({false,1,"bad",{x=0,y=0,z=0},{[2]={x=0,y=0,z=0}},{[1]={x=0,y=0,z=0},extra=true},{false},{1}}) do assert(not pcall(mc.blocks,bad)) end;assert(not pcall(mc.blocks));local huge={};for i=1,129 do huge[i]={x=0,y=0,z=0} end;assert(not pcall(mc.blocks,huge));for _,bad in ipairs({0,1,"true",{}}) do assert(not pcall(mc.blocks,{},bad)) end');
    await good('for _,p in ipairs({{x=-30000001,y=0,z=0},{x=30000000,y=0,z=0},{x=0,y=-1,z=0},{x=0,y=256,z=0},{x=0,y=0,z=-30000001},{x=0,y=0,z=30000000},{x=.5,y=0,z=0},{x=0,y=.5,z=0},{x=0,y=0,z=.5},{x=math.huge,y=0,z=0},{x=0,y=0/0,z=0},{x=0,y=0,z=-math.huge},{x=false,y=0,z=0},{y=0,z=0},{x=0,z=0},{x=0,y=0}}) do assert(not pcall(mc.blocks,{p})) end');
    if(menu||noWorld){await good('assert(mc.blocks({})==nil and mc.blocks({{x=12,y=63,z=-8}},true)==nil)');return;}
    if(stallTasks||changedPlayer||['changed','broken','long-error','bad-meta','bad-name'].includes(worldMode)){
        await good('local ok,err=pcall(mc.blocks,{{x=0,y=0,z=0},{x=12,y=63,z=-8}},true);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;
    }
    await good('assert(json.encode(mc.blocks({}))=="[]")');
    if(worldMode==='unloaded'){
        await good('local rows=mc.blocks({{x=12,y=63,z=-8},{x=0,y=0,z=0}},true);assert(#rows==2 and rows[1]==false and rows[2]==false and json.encode(rows)=="[false,false]")');return;
    }
    const id=typeMode==='modded'?9000:1,registry=typeMode==='modded'?'catfoodtest:stone':'minecraft:stone';
    await good(`local positions={{x=12,y=63,z=-8},{x=999,y=64,z=0},{x=0,y=0,z=0},{x=12,y=63,z=-8}};local rows=mc.blocks(positions);assert(#rows==4 and rows[2]==false);assert(rows[1].x==12 and rows[1].y==63 and rows[1].z==-8 and rows[1].id==${id} and rows[1].metadata==3 and rows[1].registry_name=="${registry}");assert(rows[3].id==0 and rows[3].metadata==0 and rows[3].registry_name=="minecraft:air");assert(rows[1].properties==nil and mc.blocks(positions,false)[1].properties==nil);rows[1].id=-1;assert(rows[4].id==${id} and mc.blocks(positions)[1].id==${id});assert(json.decode(json.encode(rows))[2]==false)`);
    // Exercise the maximum native copy without serializing the entire graph in one Lua segment.
    await good(`local positions={};for i=1,128 do positions[i]={x=i==64 and 999 or 12,y=i==1 and 0 or 63,z=i} end;local rows=mc.blocks(positions);assert(#rows==128 and rows[1].id==0 and rows[64]==false and rows[128].id==${id} and rows[128].z==128)`);
    await good('local rows=mc.blocks({{x=-30000000,y=0,z=29999999},{x=29999999,y=255,z=-30000000}});assert(#rows==2 and rows[1].x==-30000000 and rows[1].z==29999999 and rows[2].y==255)');
    if(propertyMode&&!['modded','empty','dense'].includes(propertyMode)){
        await good('local ok,err=pcall(mc.blocks,{{x=0,y=0,z=0},{x=12,y=63,z=-8}},true);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;
    }
    const propertyCheck=propertyMode==='empty'?'assert(json.encode(p)=="{}")':propertyMode==='dense'?'local n=0;for k,v in pairs(p) do n=n+1;assert(type(k)=="string" and v=="true") end;assert(n==64)':propertyMode==='modded'?'assert(p.mode=="catfoodtest:crushing" and p.energy=="1234567890123456789")':'assert(p.facing=="north" and p.powered=="false" and p.age=="3")';
    await good(`local positions={{x=12,y=63,z=-8},{x=0,y=0,z=0},{x=12,y=63,z=-8}};local rows=mc.blocks(positions,true);local p=rows[1].properties;${propertyCheck};assert(json.encode(rows[2].properties)=="{}");p.extra="changed";assert(rows[3].properties.extra==nil and mc.blocks(positions,true)[1].properties.extra==nil)`);
    if(propertyMode==='dense')await good('local positions={};for i=1,128 do positions[i]={x=12,y=63,z=i} end;local rows=mc.blocks(positions,true);assert(#rows==128);for _,row in ipairs(rows) do local n=0;for k,v in pairs(row.properties) do n=n+1;assert(type(k)=="string" and v=="true") end;assert(n==64) end');
    console.log('Batched ordered block copies, unloaded markers, optional properties, coordinate bounds, mod identifiers and copy isolation passed');
}
module.exports={checkBlocks};
