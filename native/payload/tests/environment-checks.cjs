const assert=require('node:assert/strict');
async function checkEnvironment(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,environmentMode,zeroState}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    await good('for _,fn in ipairs({mc.biome,mc.light}) do for _,p in ipairs({{-30000001,0,0},{30000000,0,0},{0,-1,0},{0,256,0},{0,0,30000000},{0.5,0,0},{0,0/0,0},{0,0,math.huge}}) do assert(not pcall(fn,unpack(p))) end; assert(not pcall(fn,nil,0,0)) end');
    if(menu||noWorld){await good('assert(mc.biome(0,64,0)==nil and mc.light(0,64,0)==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||['broken','world-changed','player-changed'].includes(environmentMode)){
        for(const name of ['biome','light'])await good(`local ok,err=pcall(mc.${name},12,64,-8); assert(not ok and err:find("failed or timed out",1,true)); assert(mc.health()==18.5)`);
        return;
    }
    await good('assert(mc.biome(999,64,0)==nil and mc.light(999,64,0)==nil)');
    if(worldMode==='unloaded'){await good('assert(mc.biome(12,64,-8)==nil and mc.light(12,64,-8)==nil)');return;}
    if(environmentMode&&!['modded','shadowed'].includes(environmentMode)){
        const name=environmentMode==='bad-light'?'light':'biome';
        await good(`for i=1,25 do local ok=pcall(mc.${name},12,64,-8); assert(not ok); assert(mc.health()==18.5) end`);return;
    }
    if(environmentMode==='modded'){
        await good('local b=mc.biome(12,64,-8);assert(b.id==5000 and b.name=="Modded 🧪" and b.temperature==2 and b.rainfall==.25 and mc.light(12,64,-8)==15)');return;
    }
    await good(zeroState
        ? 'local b=mc.biome(12,64,-8); assert(b.id==0 and b.temperature==0 and b.rainfall==0 and mc.light(12,64,-8)==0)'
        : 'local b=mc.biome(12,64,-8); assert(b.id==1 and b.name=="Plains 🌿" and math.abs(b.temperature-.8)<.000001 and math.abs(b.rainfall-.4)<.000001); assert(mc.light(12,64,-8)==15 and mc.light(0,0,0)==0)');
    await good('local a=mc.biome(-30000000,255,29999999); assert(type(a.name)=="string"); assert(mc.light(-30000000,255,29999999)>=0)');
    console.log('Biome and light coordinates, bounds, unloaded guards, typed metadata and zero values passed');
}
module.exports={checkEnvironment};
