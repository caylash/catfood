const assert=require('node:assert/strict');
async function checkContainerNbt(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,clickMode,containerMode,nbtMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,bad in ipairs({-1,128,.5,math.huge,0/0,false,{}}) do assert(not pcall(mc.container_nbt,bad,0)) end; for _,bad in ipairs({-1,32768,.5,math.huge,0/0,false,{}}) do assert(not pcall(mc.container_nbt,7,bad)) end; assert(not pcall(mc.container_nbt,7,nil))');
    if(menu||noWorld||containerMode==='null-container'){await good('assert(mc.container_nbt(7,0)==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||clickMode||['empty','duplicate','null-slot','negative-slot','negative-window'].includes(containerMode)||nbtMode&&!['full','empty'].includes(nbtMode)){
        await good('local ok,err=pcall(mc.container_nbt,7,0); assert(not ok and type(err)=="string"); assert(mc.health()==18.5)');return;
    }
    await good('assert(not pcall(mc.container_nbt,8,0)); assert(not pcall(mc.container_nbt,7,32767))');
    if(!nbtMode){await good('assert(mc.container_nbt(7,0)==nil)');return;}
    if(nbtMode==='empty'){await good('local nbt=mc.container_nbt(7,0); assert(nbt.type=="compound" and next(nbt.value)==nil)');return;}
    await good('local nbt=mc.container_nbt(7,0); assert(nbt.type=="compound" and nbt.value.stack_damage.value==7 and nbt.value.long.value=="9223372036854775807"); nbt.value.stack_damage.value=-1; assert(mc.container_nbt(7,0).value.stack_damage.value==7)');
    if(containerMode==='dense'){await good('assert(mc.container_nbt(7,127).value.stack_damage.value==7)');return;}
    await good('assert(mc.container_nbt(7,5)==nil); assert(mc.container_nbt(7,9).value.stack_damage.value==17); assert(not pcall(mc.container_nbt,7,1))');
    console.log('Container-slot typed NBT, actual sparse slot IDs, stale window/container rejection and copy isolation passed');
}
module.exports={checkContainerNbt};
