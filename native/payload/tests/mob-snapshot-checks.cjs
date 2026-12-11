const assert=require('node:assert/strict');

async function checkMobSnapshots(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,denseMobs,mobMode}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    await good('for _,d in ipairs({0,-1,129,math.huge,0/0}) do assert(not pcall(mc.mobs,d)); assert(not pcall(mc.nearest_mob,d)) end');
    if(menu||noWorld){await good('assert(mc.mobs()==nil and mc.nearest_mob()==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||mobMode){
        const expected=mobMode==='bad-name'?'mob name':mobMode?'query failed':'query failed';
        await good(`for i=1,${stallTasks?1:5} do local ok,err=pcall(mc.mobs); assert(not ok and err:find('${expected}',1,true),err); assert(mc.health()==18.5) end`);
        return;
    }
    await good(`local mobs=mc.mobs(); assert(#mobs==${denseMobs?128:3}); local previous=-1; local ids={}; for _,mob in ipairs(mobs) do
assert(mob.id==math.floor(mob.id) and not ids[mob.id]); ids[mob.id]=true;
assert(mob.name=='Fixture mob 🐄' and mob.health==10.5 and mob.max_health==20);
assert(mob.distance>=previous and mob.distance<=64); previous=mob.distance;
assert(mob.position.x==12.5 and mob.position.y==64);
assert(mob.bounds.min_x==12 and mob.bounds.max_x==13 and mob.bounds.min_y==64 and mob.bounds.max_y==65.8);
end
assert(mobs[1].distance==10 and mobs[#mobs].distance==${denseMobs?10:20});
local nearest=mc.nearest_mob(); assert(nearest.id==mobs[1].id and nearest.distance==10);
assert(#mc.mobs(10)==${denseMobs?128:2}); assert(json.encode(mc.mobs(5))=='[]' and mc.nearest_mob(5)==nil);
mobs[1].health=0; assert(mc.mobs()[1].health==10.5); assert(type(json.encode(mc.mobs()[1]))=='string')`);
    console.log('Mob snapshots: identity, Unicode, bounds, nearest sorting, radius, copy isolation and cap passed');
}
module.exports={checkMobSnapshots};
