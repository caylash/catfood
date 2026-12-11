const assert=require('node:assert/strict');
async function checkProjection(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,projectionMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,points in ipairs({false,{bad=true},{[2]={x=0,y=0,z=0}},{{x=0/0,y=0,z=0}},{{x=math.huge,y=0,z=0}},{{x=30000001,y=0,z=0}},{{x=0,y=0}},{{false}}}) do assert(not pcall(mc.project,points)) end; local huge={}; for i=1,129 do huge[i]={x=0,y=0,z=0} end; assert(not pcall(mc.project,huge))');
    if(menu||noWorld||['viewport','zero','buffer'].includes(projectionMode)){await good('assert(mc.project({{x=12.5,y=64,z=-17.25}})==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||['matrix','camera','missing-manager'].includes(projectionMode)){
        await good('local ok,err=pcall(mc.project,{{x=12.5,y=64,z=-17.25}}); assert(not ok and type(err)=="string"); assert(mc.health()==18.5)');return;
    }
    await good(`local result=mc.project({{x=12.5,y=64,z=-17.25},{x=12.5,y=64,z=2.75},{x=1000,y=64,z=-17.25},{x=13.5,y=64,z=-17.25},{x=12.5,y=65,z=-17.25},{x=12.5,y=64,z=-207.25}})
        assert(result.width==800 and result.height==600 and #result.points==6)
        local center=result.points[1]; assert(center.visible and math.abs(center.x-400)<.00001 and math.abs(center.y-300)<.00001 and center.depth>0 and center.depth<1)
        for _,index in ipairs({2,3,6}) do local p=result.points[index]; assert(not p.visible and p.x==nil and p.y==nil and p.depth==nil) end
        assert(result.points[4].x>center.x and result.points[5].y<center.y)
        local empty=mc.project({});assert(empty.width==800 and json.encode(empty.points)=="[]")
        local many={}; for i=1,128 do many[i]={x=12.5,y=64,z=-17.25} end; assert(#mc.project(many).points==128)
        center.x=-1; assert(mc.project({many[1]}).points[1].x==400)`);
    console.log('Batched world projection, clipping, display-pixel orientation, camera context, empty arrays and copy isolation passed');
}
module.exports={checkProjection};
