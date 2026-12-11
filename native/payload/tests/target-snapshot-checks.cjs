const assert=require('node:assert/strict');
async function checkTargetSnapshot(runtime,{targetReadMode,menu,noWorld,worldMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,distance in ipairs({0,-1,129,math.huge,0/0,false,"bad",{}}) do assert(not pcall(mc.target_block,distance)) end');
    if(menu||noWorld||['miss','entity','unloaded'].includes(worldMode)){await good('assert(mc.target_block()==nil)');return;}
    if(targetReadMode&&targetReadMode!=='face-north'){
        await good('local ok,err=pcall(mc.target_block);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;
    }
    await good('local hit=mc.target_block();assert(hit.x==12 and hit.y==63 and hit.z==-8);hit.x=100;assert(mc.target_block().x==12);assert(mc.target_block(.25)==nil)');
    await good(`local hit=mc.target_block();assert(hit.face=='${targetReadMode==='face-north'?'north':'up'}');assert(hit.hit_position.x==12.5 and hit.hit_position.y==65 and hit.hit_position.z==-9);hit.hit_position.y=100;assert(mc.target_block().hit_position.y==65);assert(json.decode(json.encode(hit)).face==hit.face)`);
    console.log('Client-thread target coordinate copy, unchanged arguments, copy isolation and missing hits passed');
}
module.exports={checkTargetSnapshot};
