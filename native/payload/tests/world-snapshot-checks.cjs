const assert=require('node:assert/strict');
async function checkWorldSnapshot(runtime,{menu,noWorld,zeroState,stallTasks,changedPlayer,worldMode,brokenState,timeOverflow,night,difficulty}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    if(menu||noWorld){await good('assert(mc.world()==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||brokenState||timeOverflow||difficulty===4){
        await good('local ok,err=pcall(mc.world); assert(not ok and type(err)=="string"); assert(type(mc.fps())=="number")');
        if(timeOverflow){const result=await runtime.execute('mc.world()');assert(!result.ok&&result.output.includes('exact integer range'),result.output);}
        return;
    }
    const id=zeroState?0:difficulty,label=['peaceful','easy','normal','hard'][id];
    await good(`local w=mc.world(); assert(w.time==4294973296 and w.total_time==8589934592 and w.raining==${!zeroState} and w.thundering==false and w.daytime==${!zeroState&&!night}); assert(w.difficulty.id==${id} and w.difficulty.name=="${label}"); w.difficulty.name="changed"; assert(mc.world().difficulty.name=="${label}"); assert(json.decode(json.encode(w)).thundering==false)`);
    console.log('Coherent client-thread world clocks, weather, daylight, difficulty, nil states and copied metadata passed');
}
module.exports={checkWorldSnapshot};
