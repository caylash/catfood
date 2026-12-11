const assert=require('node:assert/strict');
async function checkBoxProjection(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,projectionMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    const box='{min_x=12,min_y=63.5,min_z=-17.75,max_x=13,max_y=64.5,max_z=-16.75}';
    await good(`for _,mode in ipairs({false,1,"",{},"boxes","box"..string.char(0),"point"..string.char(0)}) do assert(not pcall(mc.project,{},mode)) end
        for _,boxes in ipairs({false,{bad=true},{[2]=${box}},{{min_x=0,min_y=0,min_z=0,max_x=0,max_y=0}},{{min_x=1,min_y=0,min_z=0,max_x=0,max_y=1,max_z=1}},{{min_x=0/0,min_y=0,min_z=0,max_x=1,max_y=1,max_z=1}},{{min_x=0,min_y=0,min_z=0,max_x=30000001,max_y=1,max_z=1}}}) do assert(not pcall(mc.project,boxes,"box")) end
        local huge={};for i=1,129 do huge[i]=${box} end;assert(not pcall(mc.project,huge,"box"))`);
    if(menu||noWorld||['viewport','zero','buffer'].includes(projectionMode)){await good(`assert(mc.project({${box}},"box")==nil)`);return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||['matrix','camera','missing-manager'].includes(projectionMode)){
        await good(`local ok,err=pcall(mc.project,{${box}},"box");assert(not ok and type(err)=="string");assert(mc.health()==18.5)`);return;
    }
    await good(`local result=mc.project({${box},
        {min_x=12,min_y=63,min_z=2,max_x=13,max_y=65,max_z=3},
        {min_x=999,min_y=63,min_z=-17,max_x=1000,max_y=65,max_z=-16},
        {min_x=12,min_y=63,min_z=-208,max_x=13,max_y=65,max_z=-207},
        {min_x=11.5,min_y=63,min_z=-7.45,max_x=13.5,max_y=65,max_z=-7.1},
        {min_x=12.5,min_y=64,min_z=-17.25,max_x=12.5,max_y=64,max_z=-17.25}},"box")
        assert(result.width==800 and result.height==600 and result.points==nil and #result.boxes==6)
        local center=result.boxes[1];assert(center.visible and center.width>0 and center.height>0)
        assert(math.abs(center.x+center.width/2-400)<.00001 and math.abs(center.y+center.height/2-300)<.00001)
        for _,index in ipairs({2,3,4,6}) do local b=result.boxes[index];assert(not b.visible and b.x==nil and b.y==nil and b.width==nil and b.height==nil) end
        local clipped=result.boxes[5];assert(clipped.visible and clipped.x==0 and clipped.y==0 and clipped.width==800 and clipped.height==600)
        assert(json.encode(mc.project({},"box").boxes)=="[]")
        local many={};for i=1,128 do many[i]=${box} end;assert(#mc.project(many,"box").boxes==128)
        center.x=-1;assert(mc.project({${box}},"box").boxes[1].x>=0)
        assert(mc.project({{x=12.5,y=64,z=-17.25}},"point").points[1].visible)`);
    console.log('Batched box projection, clipping through the near plane, point-mode compatibility and copy isolation passed');
}
module.exports={checkBoxProjection};
