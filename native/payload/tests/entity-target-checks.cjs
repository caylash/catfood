const assert=require('node:assert/strict');
async function checkEntityTarget(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,targetMode,entityReadMode}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    if(entityReadMode){await good('local ok,err=pcall(mc.target_entity);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;}
    if(menu||noWorld||['none','block','miss','null-entity','dead','other-world'].includes(targetMode)){
        await good('assert(mc.target_entity()==nil)');return;
    }
    if(stallTasks||changedPlayer||worldMode==='changed'||['broken','bad-name','non-finite','bad-bounds','missing-vector','non-finite-vector'].includes(targetMode)){
        const count=stallTasks||changedPlayer||worldMode==='changed'?1:20;
        await good(`for i=1,${count} do local ok,err=pcall(mc.target_entity); assert(not ok and type(err)=="string"); assert(mc.health()==18.5) end`);return;
    }
    const name=targetMode==='shadowed'?'Shadow entity':targetMode==='player'?'OneClientFixture':targetMode==='entity'?'Fixture entity':'Fixture mob 🐄';
    await good(`for i=1,20 do local e=mc.target_entity(); assert(e.id>0 and e.name=="${name}"); assert(e.position.x==12.5 and e.position.y==64 and e.position.z==-17.25 and e.distance==10); assert(e.bounds.min_x==12 and e.bounds.max_x==13 and e.bounds.min_y==64 and e.bounds.max_z==-16.75); e.position.y=100; assert(mc.target_entity().position.y==64) end`);
    await good('local h=mc.target_entity().hit_position;assert(h.x==12.5 and h.y==65 and h.z==-9);h.x=0;assert(mc.target_entity().hit_position.x==12.5)');
    await good('local e=json.decode(json.encode(mc.target_entity())); assert(e.distance==10 and type(e.name)=="string")');
    console.log('Crosshair entity ID, Unicode name, coordinates, distance, bounds and copied records passed');
}
module.exports={checkEntityTarget};
