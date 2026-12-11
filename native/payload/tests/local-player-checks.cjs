const assert=require('node:assert/strict');
async function checkLocalPlayer(runtime,{menu,stallTasks,changedPlayer,worldMode,zeroState,flightState,emptyHand,playerChecks,localPlayerMode,snapshotMode,brokenItem,cursorMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    if(menu){await good('assert(mc.player()==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||localPlayerMode||snapshotMode==='selected'||brokenItem||cursorMode==='no-inventory'){
        await good('for i=1,3 do local ok,err=pcall(mc.player); assert(not ok and type(err)=="string"); assert(type(mc.fps())=="number") end');return;
    }
    if(playerChecks){
        // Minecraft initializes on first use; allow its revision timer to start.
        await good('assert(mc.player())');
        await new Promise(resolve=>setTimeout(resolve,100));
        await good('for i=1,20 do local p=mc.player(); local revision=p.ticks_existed; assert(p.position.x==revision and p.rotation.yaw==revision and p.experience.level==revision and p.held_item.damage==revision); assert(p.health==18.5) end');
    }else{
        await good(`local p=mc.player(); assert(p.name==mc.player_name() and p.uuid==mc.player_uuid());
            for _,key in ipairs({"health","max_health","eye_height","on_ground","food_level","saturation","selected_slot","dimension","sprinting","sneaking","armor","alive","in_water","in_lava","burning","ticks_existed","hurt_time","fall_distance","air","creative","flying","allow_flying","absorption","using_item","item_use_ticks","item_use_remaining","sleeping"}) do assert(p[key]==mc[key](),key) end
            for _,key in ipairs({"position","rotation","velocity","experience"}) do for field,value in pairs(mc[key]()) do assert(p[key][field]==value,key..field) end end
            ${emptyHand||snapshotMode==='empty'?'assert(p.held_item==nil)':'assert(p.held_item.count==32 and p.held_item.registry_name==mc.held_item().registry_name)'}
            assert(p.creative==${!zeroState&&!flightState} and p.flying==${!zeroState&&flightState}); assert(type(json.encode(p))=="string")`);
    }
    await good('local p=mc.player(); p.position.x=-999999; p.rotation.yaw=-999999; p.experience.level=-999999; if p.held_item then p.held_item.count=-1 end; local q=mc.player(); assert(q.position.x~=-999999 and q.rotation.yaw~=-999999 and q.experience.level~=-999999); if q.held_item then assert(q.held_item.count==32) end');
    console.log('Coherent local-player snapshot, original field contract and copy isolation passed');
}
module.exports={checkLocalPlayer};
