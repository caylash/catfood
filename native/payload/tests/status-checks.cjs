const assert = require('node:assert/strict');

async function checkStatus(runtime, { menu, zeroState, brokenState, brokenItem, flightState, unavailablePlayer }) {
    const good = async source => {
        const result = await runtime.execute(source);
        assert(result.ok, result.output);
    };
    const names = ['player_uuid','max_health','eye_height','alive','in_water','in_lava','burning','ticks_existed','hurt_time','eye_position','look_direction','saturation','world_total_time','raining','thundering','fall_distance','air','creative','flying','allow_flying'];
    const useNames=['absorption','using_item','item_use_ticks','item_use_remaining','sleeping'];
    names.push(...useNames);
    if (menu) {
        await good(names.map(name => 'assert(mc.'+name+'()==nil)').join(';'));
        return;
    }
    if (brokenState) {
        await good('for i=1,25 do for _,name in ipairs({"absorption","using_item","item_use_ticks","item_use_remaining","sleeping"}) do local ok,err=pcall(mc[name]); assert(not ok and err:find("could not read player state",1,true),name); assert(mc.health()==18.5) end end');
        await good('for i=1,50 do for _,name in ipairs({"air","creative","flying","allow_flying"}) do local ok,err=pcall(mc[name]); assert(not ok and type(err)=="string",name); assert(mc.health()==18.5) end end');
        await good('for _,name in ipairs({"saturation","world_total_time","raining","thundering"}) do local ok=pcall(mc[name]); assert(not ok,name); assert(mc.food_level()==17) end');
        await good('for i=1,50 do for _,name in ipairs({"player_uuid","max_health","burning","player"}) do local ok=pcall(mc[name]); assert(not ok,name); assert(mc.health()==18.5) end end');
        await good('assert(mc.player_name()=="OneClientFixture"); assert(mc.eye_height()>1)');
        return;
    }
    await good(zeroState
        ? 'assert(mc.absorption()==0 and mc.using_item()==false and mc.item_use_ticks()==0 and mc.item_use_remaining()==0 and mc.sleeping()==true)'
        : 'assert(mc.absorption()==6.5 and mc.using_item()==true and mc.item_use_ticks()==8 and mc.item_use_remaining()==24 and mc.sleeping()==false)');
    if(!brokenItem&&!unavailablePlayer)await good('local p=mc.player(); for _,name in ipairs({"absorption","using_item","item_use_ticks","item_use_remaining","sleeping"}) do assert(p[name]==mc[name](),name) end');
    await good(zeroState
        ? 'assert(mc.fall_distance()==0 and mc.air()==-5); assert(mc.creative()==false and mc.flying()==false and mc.allow_flying()==false)'
        : `assert(mc.fall_distance()==3.75 and mc.air()==280); assert(mc.creative()==${flightState?'false':'true'} and mc.flying()==${flightState?'true':'false'} and mc.allow_flying()==true)`);
    if(!brokenItem&&!unavailablePlayer)await good('local p=mc.player(); for _,name in ipairs({"fall_distance","air","creative","flying","allow_flying"}) do assert(p[name]==mc[name](),name) end');
    await good(zeroState?'assert(mc.saturation()==0)':'assert(mc.saturation()==4.25)');
    if(!brokenItem&&!unavailablePlayer)await good('assert(mc.player().saturation==mc.saturation())');
    await good('assert(mc.player_uuid()=="12345678-1234-5678-9abc-def012345678"); assert(mc.max_health()==40)');
    await good(zeroState
        ? 'assert(mc.eye_height()==0); assert(mc.alive()==false); assert(mc.in_water()==false); assert(mc.in_lava()==true); assert(mc.burning()==false); assert(mc.ticks_existed()==0); assert(mc.hurt_time()==0)'
        : 'assert(math.abs(mc.eye_height()-1.54)<0.000001); assert(mc.alive()==true); assert(mc.in_water()==true); assert(mc.in_lava()==false); assert(mc.burning()==true); assert(mc.ticks_existed()==123456); assert(mc.hurt_time()==7)');
    await good('local p,e=mc.position(),mc.eye_position(); assert(e.x==p.x and e.z==p.z); assert(math.abs(e.y-p.y-mc.eye_height())<0.000001)');
    await good('local d=mc.look_direction(); assert(math.abs(d.x*d.x+d.y*d.y+d.z*d.z-1)<0.000001); assert(d.x>0 and d.y<0 and d.z<0)');
    await good(`local cases={{0,0,0,0,1},{90,0,-1,0,0},{180,0,0,0,-1},{-90,0,1,0,0},{0,90,0,-1,0},{0,-90,0,1,0},{720,0,0,0,1}}
for _,c in ipairs(cases) do
    mc.rotation=function() return {yaw=c[1],pitch=c[2]} end
    local d=mc.look_direction()
    assert(math.abs(d.x-c[3])<0.000001 and math.abs(d.y-c[4])<0.000001 and math.abs(d.z-c[5])<0.000001)
end
mc.rotation=function() return nil end; assert(mc.look_direction()==nil)
mc.eye_height=function() return nil end; assert(mc.eye_position()==nil)`);
    if (!brokenItem&&!unavailablePlayer) await good('local p=mc.player(); assert(p.uuid==mc.player_uuid() and p.max_health==40); assert(p.eye_height==mc.eye_height() and p.alive==mc.alive()); assert(p.ticks_existed==mc.ticks_existed() and p.hurt_time==mc.hurt_time()); assert(p.in_water==mc.in_water() and p.in_lava==mc.in_lava() and p.burning==mc.burning())');
}

module.exports = { checkStatus };
