-- Match initialize_runtime's LUAJIT_MODE_ENGINE|LUAJIT_MODE_OFF policy.
jit.off()
local create=dofile('native/payload/tests/events-fixture.lua')
local rounds=tonumber(arg[1])or 250
local runs,parallel_runs,failures,opens,closes=0,0,0,0,0
local low,high
local function exercise(index)
    local f=create()
    local handles={}
    for _,name in ipairs({'healthChange','weatherChange','positionChange','inventoryChange','scoreboardChange','sidebarChange','tabPlayerAdded','tabPlayerRemoved','tabPlayerChanged','targetBlockChange','targetEntityChange','biomeChange','lightChange','nearbyEntityAdded','nearbyEntityRemoved','velocityChange','airChange','absorptionChange','maxHealthChange','sleepingChange'})do
        handles[#handles+1]=f.listen(name)
    end
    handles[#handles+1]=f.events.watch_blocks({{x=0,y=0,z=0}},function()end)
    assert(f.opens==1 and f.timer)
    assert(f.events.stats().subscriptions==21)
    assert(f.tick());assert(f.tick())
    f.state.mobs={{id=index,name='Pig'}};f.state.players={{id=index,uuid='other',name='Player'}}
    f.context.health=19;f.state.player.position.x=1;f.state.world.raining=true
    f.state.player.velocity.x=1;f.state.player.air=299;f.state.player.absorption=1;f.state.player.max_health=22;f.state.player.sleeping=true
    assert(f.tick());assert(f.deliveries>=4)
    f.context.present=false;assert(f.tick());f.context.present=true;assert(f.tick())
    local count=f.deliveries;f.context.world_token=2;f.state.mobs={};assert(f.tick());assert(f.deliveries==count)
    local mode=index%5
    if mode==0 then
        assert(f.events.clear()==#handles)
        for _,handle in ipairs(handles)do assert(not f.events.off(handle))end
        assert(not f.timer and not f.bridge)
        local handle=f.listen('nearbyEntityAdded');assert(f.tick());assert(f.events.off(handle))
    elseif mode==1 then
        f.close('stop') -- Model the host destroying the run, including its native bridge/timer.
    elseif mode==2 then
        f.query_error='mobs';local ok,why=f.tick();assert(not ok and why:find('fixture query failure',1,true))
    elseif mode==3 then
        f.events.on('nearbyEntityAdded',function()error('expected callback failure')end)
        assert(f.tick());f.state.mobs={{id=-index,name='Cow'}}
        local ok,why=f.tick();assert(not ok and why:find('expected callback failure',1,true))
    else
        for _,handle in ipairs(handles)do f.events.off(handle)end
        local once
        once=f.events.once('nearbyEntityAdded',function()assert(not f.events.off(once))end)
        assert(f.tick());f.state.mobs={{id=index+1,name='Pig'}};assert(f.tick())
        assert(not f.timer and not f.bridge)
    end
    handles=nil
    f.close('retire')
    assert(not f.timer and not f.bridge and f.opens==f.closes)
    return f
end
local function parallel()
    local live={}
    for slot=1,8 do
        local f=create();f.listen('nearbyEntityAdded');f.listen('nearbyEntityRemoved');assert(f.tick());live[slot]=f
    end
    live[1].state.mobs={{id=1,name='Pig'}}
    for slot,f in ipairs(live)do assert(f.tick());assert(f.deliveries==(slot==1 and 1 or 0))end
    live[1].close('stop')
    for slot=2,8 do assert(live[slot].bridge and live[slot].timer and live[slot].tick())end
    for slot=8,2,-1 do live[slot].close('reload')end
    return live
end
for round=1,rounds do
    local fixtures={}
    for slot=1,8 do
        local f=exercise((round-1)*8+slot)
        fixtures[#fixtures+1]=f
        runs=runs+1;failures=failures+f.errors;opens=opens+f.opens;closes=closes+f.closes
    end
    for _,f in ipairs(parallel())do
        fixtures[#fixtures+1]=f;parallel_runs=parallel_runs+1;opens=opens+f.opens;closes=closes+f.closes
    end
    collectgarbage('collect')
    for _,f in ipairs(fixtures)do assert(f.weak[1]==nil,'retired event environment retained')end
    fixtures=nil;collectgarbage('collect')
    if round>=25 then local heap=collectgarbage('count');low=low and math.min(low,heap)or heap;high=high and math.max(high,heap)or heap end
end
assert(opens==closes)
assert(not low or high-low<256,'retired heap did not remain bounded within 256 KiB')

-- Allocation rollback and callback captures must be released even with retained handles.
local f=create();f.fail_timer=true
assert(not pcall(f.listen,'nearbyEntityAdded'));assert(not f.timer and not f.bridge and f.opens==f.closes)
f.fail_timer=false;f.fail_open=true;assert(not pcall(f.listen,'nearbyEntityAdded'));assert(not f.timer and not f.bridge)
f.fail_open=false
local weak=setmetatable({},{__mode='v'})
local handle
do local capture={string.rep('x',65536)};weak[1]=capture;handle=f.events.on('nearbyEntityAdded',function()return capture end)end
assert(f.events.off(handle));collectgarbage('collect');assert(weak[1]==nil,'unsubscribed callback retained its captured object')
local foreign=create();local other=foreign.listen('healthChange')
assert(not pcall(f.events.off,other));foreign.events.off(other);other=nil;foreign.close()
handle=nil;f.close();collectgarbage('collect');assert(f.weak[1]==nil)
do
    local quota=create();local handles={}
    for i=1,32 do handles[i]=quota.listen('nearbyEntityAdded')end
    assert(not pcall(quota.listen,'nearbyEntityAdded'))
    assert(quota.opens==1 and quota.bridge)
    for _,item in ipairs(handles)do quota.events.off(item)end
    handles=nil
    local positions={};for i=1,128 do positions[i]={x=i,y=0,z=0}end
    local watch=quota.events.watch_blocks(positions,function()end)
    assert(not pcall(quota.events.watch_blocks,{{x=0,y=0,z=0}},function()end))
    assert(quota.events.off(watch));watch=nil
    watch=quota.events.watch_blocks(positions,function()end);assert(quota.events.off(watch));watch=nil
    assert(quota.opens==quota.closes and not quota.timer)
    quota.close();collectgarbage('collect');assert(quota.weak[1]==nil)
end
print(string.format('{"sequential_runs":%d,"concurrent_run_lifecycles":%d,"expected_failures":%d,"bridge_opens":%d,"bridge_closes":%d,"retired_heap_min_kib":%.3f,"retired_heap_max_kib":%.3f,"status":"passed","host":"isolated Lua model"}',runs,parallel_runs,failures,opens,closes,low or 0,high or 0))
