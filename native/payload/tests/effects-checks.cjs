const assert=require('node:assert/strict');
async function checkEffects(runtime,{menu,noWorld,zeroState,stallTasks,changedPlayer,worldMode,effectsMode}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    await good('for _,id in ipairs({-1,.5,math.huge,0/0,2147483648,"1",false,{}}) do assert(not pcall(mc.effect,id)) end; assert(not pcall(mc.effect,nil))');
    if(menu||noWorld){await good('assert(mc.effects()==nil and mc.effect(1)==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||effectsMode&&effectsMode!=='dense'){
        const count=stallTasks||changedPlayer||worldMode==='changed'?1:20;
        await good(`for i=1,${count} do local ok,err=pcall(mc.effects); assert(not ok and type(err)=="string"); assert(mc.health()==${zeroState?0:18.5}) end`);return;
    }
    if(zeroState){await good('assert(#mc.effects()==0 and json.encode(mc.effects())=="[]" and mc.effect(1)==nil)');return;}
    if(effectsMode==='dense'){
        await good('local effects=mc.effects(); assert(#effects==256); for i,e in ipairs(effects) do assert(e.id==i-1 and e.level==e.amplifier+1) end; assert(mc.effect(255).id==255)');return;
    }
    await good('local effects=mc.effects(); assert(#effects==3 and effects[1].id==1 and effects[2].id==5 and effects[3].id==8); local speed=mc.effect(1); assert(speed.name=="potion.moveSpeed" and speed.amplifier==1 and speed.level==2 and speed.duration==321 and speed.ambient==false and speed.particles==true); local strength=mc.effect(5); assert(strength.amplifier==0 and strength.level==1 and strength.duration==0 and strength.ambient==true and strength.particles==false); assert(mc.effect(0)==nil and mc.effect(2147483647)==nil); assert(effects[3].name=="potion.jump 🐈"); effects[1].duration=-1; assert(mc.effect(1).duration==321); assert(json.decode(json.encode(effects))[2].ambient==true)');
    console.log('Effect snapshots, sorted IDs, amplifier levels, durations, flags, Unicode and copy isolation passed');
}
module.exports={checkEffects};
