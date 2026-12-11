const assert=require('node:assert/strict');
async function checkRotation(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,rotationMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,bad in ipairs({math.huge,-math.huge,0/0,"bad",false,{}}) do assert(not pcall(mc.set_rotation,bad,0));assert(not pcall(mc.set_rotation,0,bad)) end; assert(not pcall(mc.set_rotation));assert(not pcall(mc.set_rotation,0));assert(not pcall(mc.set_rotation,0,90.001));assert(not pcall(mc.set_rotation,0,-90.001))');
    assert.equal((await audit())[0],0);
    if(menu||noWorld||stallTasks||changedPlayer||worldMode==='changed'||rotationMode==='broken'){
        await good('local ok,err=pcall(mc.set_rotation,45,20);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');
        assert.equal((await audit())[0],0);return;
    }
    const angles=[[45,20,45],[-180,-90,-180],[180,90,-180],[540,0,-180],[-540,-12,-180],[360,0,0],[-720,30,0],[179.9999999,5,-180],[Number.MAX_VALUE,0,Number.MAX_VALUE%360>=180?Number.MAX_VALUE%360-360:Number.MAX_VALUE%360]];
    for(let i=0;i<angles.length;i++){
        const [yaw,pitch,normalized]=angles[i];
        await good(`assert(mc.set_rotation(${yaw},${pitch})==nil);local r=mc.rotation();assert(math.abs(r.yaw-(${normalized}))<0.0001 and r.pitch==${pitch})`);
        const actual=await audit();
        assert.equal(actual[0],i+1);assert(Math.abs(actual[1]-normalized)<0.0001);assert.equal(actual[2],pitch);
        assert.equal(actual[3],actual[1]);assert.equal(actual[4],actual[2]);
    }
    await good('mc.set_rotation(-90.5,22.25);assert(mc.rotation().yaw==-90.5 and mc.rotation().pitch==22.25)');
    console.log('Client-thread view rotation, canonical fields, yaw wrapping, pitch bounds and interpolation state passed');
}
module.exports={checkRotation};
