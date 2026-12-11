const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
async function checkRaycast(runtime,command,{menu=false,missingGame=false,stallTasks=false}={}){
    let passed=0;
    const good=async source=>{const run=await runtime.execute(source);assert(run.ok,run.output+'\nSource: '+source);passed++;};
    const from='{x=.5,y=64.5,z=.5}',to='{x=5.5,y=64.5,z=.5}';
    const cast=`mc.raycast(${from},${to})`;
    if(missingGame||stallTasks){
        await good(`local ok,err=pcall(function()return ${cast} end);assert(not ok and type(err)=='string');assert(2+2==4)`);
        console.log('Raycasts fail safely '+(missingGame?'without Minecraft':'when client tasks stall'));return;
    }
    if(menu){await good(`local h,s=${cast};assert(h==nil and s=='no_world')`);console.log('Raycasts report no_world at menus');return;}
    await good(`assert(catfood.api_version==78 and catfood.has('mc.raycast'));local h,s=${cast};assert(s=='hit' and h.x==2 and h.y==64 and h.z==0 and h.face=='west' and h.distance==1.5);assert(h.hit_position.x==2 and h.hit_position.y==64.5 and h.hit_position.z==.5)`);
    await good(`local a=${cast};a.hit_position.x=100;a.face='wrong';local b=${cast};assert(b.hit_position.x==2 and b.face=='west')`);
    for(const [a,b,face,point,distance]of [
        ['{x=5.5,y=64.5,z=.5}',from,'east','h.hit_position.x==3',2.5],
        ['{x=2.5,y=62.5,z=.5}','{x=2.5,y=66.5,z=.5}','down','h.hit_position.y==64',1.5],
        ['{x=2.5,y=66.5,z=.5}','{x=2.5,y=62.5,z=.5}','up','h.hit_position.y==65',1.5],
        ['{x=2.5,y=64.5,z=-2}','{x=2.5,y=64.5,z=2}','north','h.hit_position.z==0',2],
        ['{x=2.5,y=64.5,z=3}','{x=2.5,y=64.5,z=-2}','south','h.hit_position.z==1',2]
    ])await good(`local h,s=mc.raycast(${a},${b});assert(s=='hit' and h.face=='${face}' and ${point} and h.distance==${distance})`);
    await good(`local h,s=mc.raycast(${from},{x=2,y=64.5,z=.5});assert(s=='hit' and h.distance==1.5);h,s=mc.raycast({x=2-1e-8,y=64.5,z=.5},{x=2+1e-8,y=64.5,z=.5});assert(s=='hit' and h.distance>0 and h.distance<2e-8)`);
    await good(`local h,s=mc.raycast({x=.5,y=62.5,z=-1.5},{x=4.5,y=66.5,z=2.5});assert(s=='hit' and math.abs(h.distance-math.sqrt(6.75))<1e-9)`);
    await good(`local h,s=mc.raycast({x=0,y=80,z=0},{x=0,y=80,z=96});assert(h==nil and s=='miss');local n=96/math.sqrt(3);h,s=mc.raycast({x=0,y=80,z=0},{x=n,y=80+n,z=n});assert(h==nil and s=='miss')`);
    for(const mode of ['shadowed','liquid','no-collision','slab','inside','negative','far','miss','enum-miss']){
        await command('mode:'+mode);
        if(mode==='liquid')await good(`local h,s=${cast};assert(h==nil and s=='miss');h,s=mc.raycast(${from},${to},{stop_on_liquid=true});assert(s=='hit' and h.x==2)`);
        else if(mode==='no-collision')await good(`assert(${cast});local h,s=mc.raycast(${from},${to},{ignore_non_collidable=true});assert(h==nil and s=='miss')`);
        else if(mode==='slab')await good(`local h,s=${cast};assert(h and s=='hit');h,s=mc.raycast({x=.5,y=64.75,z=.5},{x=5.5,y=64.75,z=.5});assert(h==nil and s=='miss')`);
        else if(mode==='inside')await good(`local h,s=${cast};assert(s=='hit' and h.face=='east' and h.hit_position.x==1 and h.distance==.5)`);
        else if(mode==='negative')await good(`local h,s=mc.raycast({x=-5,y=64.5,z=-.5},{x=-1,y=64.5,z=-.5});assert(s=='hit' and h.x==-3 and h.z==-1 and h.face=='west' and h.distance==2)`);
        else if(mode==='far')await good(`local h,s=mc.raycast(${from},{x=96.5,y=64.5,z=.5});assert(s=='hit' and h.x==80 and h.distance==79.5)`);
        else if(mode==='miss'||mode==='enum-miss')await good(`local h,s=${cast};assert(h==nil and s=='miss')`);
        else await good(`local h,s=${cast};assert(s=='hit' and h.face=='west' and h.hit_position.x==2)`);
    }
    for(const mode of ['menu','no-world','unloaded']){
        await command('mode:'+mode);await good(`local h,s=${cast};assert(h==nil and s=='${mode==='unloaded'?'unloaded':'no_world'}')`);
        assert.equal(await command('counts'),mode==='unloaded'?'1 0':'0 0');
    }
    await command('mode:');
    for(const args of [
        '',`nil,${to}`,`false,${to}`,`{},${to}`,`{x='1',y=64,z=0},${to}`,`{x=0/0,y=64,z=0},${to}`,`{x=math.huge,y=64,z=0},${to}`,
        `{x=30000001,y=64,z=0},${to}`,`{x=-30000001,y=64,z=0},${to}`,`${from},{x=.5,y=64.5,z=.5}`,`${from},{x=96.5001,y=64.5,z=.5}`,
        `${from},${to},false`,`${from},${to},{stop_on_liquid=1}`,`${from},${to},{ignore_non_collidable='yes'}`,`${from},${to},{unknown=true}`,`${from},${to},{[1]=true}`,`${from},${to},{['stop_on_liquid'..string.char(0)]=true}`,
        `setmetatable({},{__index=function()return 1 end}),${to}`
    ])await good(`local ok,err=pcall(function()return mc.raycast(${args}) end);assert(not ok and type(err)=='string')`);
    assert.equal(await command('counts'),'0 0','Invalid Lua inputs must not schedule a game query');
    await good(`local h,s=mc.raycast(${from},${to},{stop_on_liquid=false,ignore_non_collidable=false});assert(s=='hit' and h)`);
    for(const mode of ['loaded-world-change','loaded-player-change','loaded-broken','world-change','player-change','position-world-change','position-player-change','broken','bad-kind','entity-hit','missing-position','missing-face','missing-vector','non-finite-vector','outside-segment','off-segment','out-of-range-vector','bad-block']){
        await command('mode:'+mode);await good(`local ok,err=pcall(function()return ${cast} end);assert(not ok and type(err)=='string')`);
        await command('mode:');await good(`local h,s=${cast};assert(s=='hit' and h.distance==1.5)`);
    }
    await good(fs.readFileSync(path.resolve(__dirname,'../../../examples/raycast.lua'),'utf8'));
    const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));
    await good(`local h,s=${cast};assert(s=='hit' and h.face=='west')`);
    console.log(passed+' raycast geometry, mapping, input, context and recovery checks passed');
}
module.exports={checkRaycast};
