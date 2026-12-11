const assert=require('node:assert/strict');
async function checkWorldState(runtime,{menu,noWorld,zeroState,paused,singleplayer,night,difficulty,brokenState}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    if(brokenState){
        for(const name of ['paused','singleplayer','daytime','difficulty'])await good(`for i=1,25 do assert(not pcall(mc.${name})); assert(type(mc.fps())=="number") end`);
        return;
    }
    await good(`assert(mc.paused()==${paused} and mc.singleplayer()==${singleplayer}); assert(mc.screen_open()==false)`);
    if(menu||noWorld){await good('assert(mc.daytime()==nil and mc.difficulty()==nil)');return;}
    if(difficulty===4){await good('for i=1,25 do local ok,err=pcall(mc.difficulty); assert(not ok and err:find("difficulty")); assert(mc.health()==18.5) end');return;}
    const id=zeroState?0:difficulty,label=['peaceful','easy','normal','hard'][id];
    await good(`for i=1,50 do local d=mc.difficulty(); assert(d.id==${id} and d.name=="${label}"); assert(mc.daytime()==${!zeroState&&!night}) end`);
    await good(`local d=mc.difficulty(); d.name="changed"; assert(mc.difficulty().name=="${label}")`);
    console.log('Pause, singleplayer, daytime, difficulty labels, zero values and snapshots passed');
}
module.exports={checkWorldState};
