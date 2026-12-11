const assert=require('node:assert/strict');
async function checkBlockProperties(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,propertyMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,bad in ipairs({0,1,"true",{}}) do assert(not pcall(mc.block,12,63,-8,bad)) end');
    if(menu||noWorld){await good('assert(mc.block(12,63,-8,true)==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'){
        await good('local ok,err=pcall(mc.block,12,63,-8,true);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;
    }
    if(worldMode==='unloaded'){await good('assert(mc.block(12,63,-8,true)==nil)');return;}
    await good('assert(mc.block(12,63,-8).properties==nil);assert(mc.block(12,63,-8,false).properties==nil);assert(mc.block(999,64,0,true)==nil)');
    if(propertyMode&&!['modded','empty','dense'].includes(propertyMode)){
        await good('local ok,err=pcall(mc.block,12,63,-8,true);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;
    }
    if(propertyMode==='empty'){
        await good('local b=mc.block(12,63,-8,true);assert(json.encode(b.properties)=="{}")');return;
    }
    if(propertyMode==='dense'){
        await good('local p=mc.block(12,63,-8,true).properties;local count=0;for key,value in pairs(p) do count=count+1;assert(type(key)=="string" and value=="true") end;assert(count==64)');return;
    }
    const expected=propertyMode==='modded'?'assert(p.mode=="catfoodtest:crushing" and p.energy=="1234567890123456789")':'assert(p.facing=="north" and p.powered=="false" and p.age=="3")';
    await good(`local b=mc.block(12,63,-8,true);assert(b.id==1 and b.metadata==3 and b.registry_name=="minecraft:stone");local p=b.properties;${expected};p.extra="changed";assert(mc.block(12,63,-8,true).properties.extra==nil);assert(json.decode(json.encode(b)).properties.extra=="changed")`);
    console.log('Optional copied block properties, serialized mod values, bounds and client-thread block details passed');
}
module.exports={checkBlockProperties};
