const assert=require('node:assert/strict');
async function checkPlayerSnapshots(runtime,{menu,noWorld,zeroState,stallTasks,changedPlayer,worldMode,playerMode}) {
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);};
    await good('for _,d in ipairs({0,-1,129,math.huge,0/0,false,{}}) do assert(not pcall(mc.players,d) and not pcall(mc.nearest_player,d)) end');
    if(menu||noWorld){await good('assert(mc.players()==nil and mc.nearest_player()==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||['broken','bad-name','non-finite','null-uuid'].includes(playerMode)){
        const count=stallTasks||changedPlayer||worldMode==='changed'?1:10;
        await good(`for i=1,${count} do local ok,err=pcall(mc.players); assert(not ok and type(err)=="string"); assert(mc.health()==18.5) end`);return;
    }
    if(zeroState||playerMode==='empty'||playerMode==='stale'){await good('assert(#mc.players()==0 and mc.nearest_player()==nil and json.encode(mc.players())=="[]")');return;}
    const count=playerMode==='dense'?128:3;
    await good(`local players=mc.players(); assert(#players==${count}); local previous=-1; local ids,uuids={},{}; local own=mc.player_uuid(); for _,p in ipairs(players) do assert(p.name:find("Remote 🐈 ",1,true)==1 and p.uuid~=own and #p.uuid==36 and not uuids[p.uuid] and not ids[p.id]); uuids[p.uuid]=true; ids[p.id]=true; assert(p.distance>=previous and p.distance<=64 and p.health==18.5 and p.max_health==40); previous=p.distance; assert(p.bounds.min_x==12 and p.bounds.max_x==13) end; local nearest=mc.nearest_player(); assert(nearest.uuid==players[1].uuid); players[1].health=-1; assert(mc.nearest_player().health==18.5); assert(json.decode(json.encode(nearest)).uuid==nearest.uuid)`);
    await good(playerMode==='dense'?'local players=mc.players(); assert(players[1].distance<.101 and players[128].distance<12.801); assert(mc.nearest_player(.01)==nil)':'assert(mc.nearest_player().distance==10 and #mc.players(15)==2 and #mc.players(5)==0 and mc.nearest_player(5)==nil)');
    console.log('Other-player snapshots, local exclusion, nearest sorting, UUIDs, radius, caps and copied metadata passed');
}
module.exports={checkPlayerSnapshots};
