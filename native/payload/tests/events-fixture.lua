-- Isolated Lua host model: copies snapshots and owns one timer/bridge per run.
-- This does not simulate JNI timing, JVM threads, or native cancellation.
local function copy(value)
    if type(value)~='table'then return value end
    local out={};for key,item in pairs(value)do out[key]=copy(item)end;return out
end
return function(source)
    local f={reads={},opens=0,closes=0,errors=0,deliveries=0,snapshots={}}
    f.context={present=true,world_present=true,player_token=1,world_token=1,uuid='local',alive=true,health=20,hunger=20,armor=0,experience=0,level=0,hotbar=1}
    f.state={
        player={position={x=0,y=64,z=0},rotation={yaw=0,pitch=0},velocity={x=0,y=0,z=0},air=300,absorption=0,max_health=20,sleeping=false,sprinting=false,sneaking=false,on_ground=true,in_water=false,in_lava=false,burning=false,using_item=false,flying=false},
        world={time=0,total_time=0,raining=false,thundering=false,daytime=true,difficulty={id=2,name='normal'}},
        inventory_snapshot={selected_slot=0,inventory={},armor={}},scoreboard={objectives={},teams={},displays={}},
        tab_list={},mobs={},players={},effects={},biome={id=1,name='Plains',temperature=.8,rainfall=.4},light=0,
        blocks={id=1,metadata=0,registry_name='minecraft:stone',properties={variant='stone'}}
    }
    local env
    local function close_bridge()
        if f.bridge then f.bridge=false;f.closes=f.closes+1 end
    end
    function f.close(reason)
        if f.timer then f.timer.disconnect()end
        close_bridge();f.events=nil;env=nil;f.closed=reason or 'stop'
    end
    local function query(name)
        f.reads[name]=(f.reads[name]or 0)+1
        if f.query_error==name then error('fixture query failure: '..name)end
        if f.churn==name then f.context.world_token=f.context.world_token+1;f.churn=nil end
        local result=copy(f.state[name])
        if f.track_snapshots and type(result)=='table'then
            f.snapshots[name]=setmetatable({result,result.objectives or result.inventory,result.teams or result.armor,result.sidebar or result.held_item},{__mode='v'})
        end
        return result
    end
    env=setmetatable({mc={},catfood={},require=function()error('unknown built-in module')end},{__index=_G})
    env.__catfood_status={open=function()
        if f.fail_open then error('fixture bridge allocation failure')end
        assert(not f.bridge);f.bridge=true;f.opens=f.opens+1
    end,close=close_bridge,sample=function(effects)
        assert(f.bridge)
        f.reads.status=(f.reads.status or 0)+1
        if f.query_error=='status'then error('fixture status failure')end
        local result=copy(f.context)
        if effects then result.effects=query('effects')end
        return result
    end}
    env.catfood.every=function(interval,callback)
        assert(interval==.1 and not f.timer)
        if f.fail_timer then error('fixture timer allocation failure')end
        local timer={fn=callback}
        function timer.disconnect()timer.fn=nil;if f.timer==timer then f.timer=nil end end
        f.timer=timer;return timer
    end
    for _,name in ipairs({'world','player','inventory_snapshot','scoreboard','tab_list','biome','light','target_block','target_entity'})do
        local key=name;env.mc[key]=function()return query(key)end
    end
    for _,name in ipairs({'mobs','players'})do
        local key=name;env.mc[key]=function(radius)assert(radius==64);return query(key)end
    end
    env.mc.blocks=function(positions,properties)
        assert(properties)
        local block=query('blocks')
        local rows={};for i=1,#positions do rows[i]=copy(block)end;return rows
    end
    f.weak=setmetatable({env},{__mode='v'})
    setfenv(assert(loadfile(source or 'native/payload/events.lua')),env)()
    f.events=env.events
    function f.tick()
        local timer=f.timer
        if not timer then return true end
        local ok,why=pcall(timer.fn)
        if not ok then f.errors=f.errors+1;f.close('failure')end
        return ok,why
    end
    function f.listen(name,callback)
        return f.events.on(name,callback or function()f.deliveries=f.deliveries+1 end)
    end
    return f
end
