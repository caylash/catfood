jit.off()
local create=dofile('native/payload/tests/events-fixture.lua')
local f=create();f.track_snapshots=true
local names=f.events.names()
assert(#names>35)
for i=2,#names do assert(names[i]>names[i-1])end
local found={};for _,name in ipairs(names)do found[name]=true end
for _,name in ipairs({'velocityChange','airChange','absorptionChange','maxHealthChange','sleepingChange'})do assert(found[name])end
assert(not found.blockWatch);names[1]='invalid';assert(f.events.names()[1]~='invalid')
assert(f.events.stats().subscriptions==0 and not f.events.stats().sampling and f.events.clear()==0)
local changes={}
for _,name in ipairs({'velocityChange','airChange','absorptionChange','maxHealthChange','sleepingChange'})do
    local key=name;f.events.on(key,function(event)changes[key]=event end)
end
assert(f.tick());assert(next(changes)==nil)
f.state.player.velocity.x=2;f.state.player.air=250;f.state.player.absorption=4;f.state.player.max_health=24;f.state.player.sleeping=true
assert(f.tick());assert(changes.velocityChange.previous.x==0 and changes.velocityChange.current.x==2)
assert(changes.airChange.previous==300 and changes.airChange.current==250)
assert(changes.absorptionChange.current==4 and changes.maxHealthChange.current==24 and changes.sleepingChange.current)
local stats=f.events.stats();assert(stats.subscriptions==5 and stats.by_event.airChange==1 and stats.sampling)
stats.by_event.airChange=999;assert(f.events.stats().by_event.airChange==1)
assert(f.events.clear()==5 and not f.timer and not f.bridge)

-- Keep one light subscription alive while bulky, now-unused families are released.
local health=f.listen('healthChange')
f.state.scoreboard.objectives={{name='Objective',scores={{name='Player',value=1}}}}
f.state.scoreboard.teams={{name='Team',members={'Player'}}}
f.state.scoreboard.sidebar={title='Sidebar',lines={{name='Player',value=1}}}
local sidebar=f.listen('sidebarChange');assert(f.tick());collectgarbage('collect')
local weak=f.snapshots.scoreboard
assert(weak[1]==nil and weak[2]==nil and weak[3]==nil and weak[4]~=nil,'sidebar listener retained full scoreboard')
assert(f.events.off(sidebar));collectgarbage('collect');assert(weak[4]==nil,'last sidebar unsubscribe retained baseline')

f.state.inventory_snapshot.inventory={{slot=0,count=3,registry_name='minecraft:stone'}}
f.state.inventory_snapshot.armor={{slot=0,count=1,registry_name='minecraft:diamond_helmet'}}
f.state.inventory_snapshot.held_item={count=3,registry_name='minecraft:stone'}
local held=f.listen('heldItemChange');assert(f.tick());collectgarbage('collect')
weak=f.snapshots.inventory_snapshot
assert(weak[1]~=nil and weak[2]==nil and weak[3]==nil and weak[4]~=nil,'held-item listener retained inventory/armor')
assert(f.events.off(held));collectgarbage('collect');assert(weak[1]==nil and weak[4]==nil)

local full=f.listen('scoreboardChange');assert(f.tick());collectgarbage('collect')
weak=f.snapshots.scoreboard;assert(weak[2]and weak[3]);assert(f.events.off(full));collectgarbage('collect')
assert(weak[1]==nil and weak[2]==nil and weak[3]==nil,'unsubscribe retained unused scoreboard while another family stayed active')
f.state.player.held_item={name='Unneeded held-item metadata'}
local position=f.listen('positionChange');assert(f.tick());collectgarbage('collect')
weak=f.snapshots.player;assert(weak[1]and weak[4]==nil,'movement listener retained unrelated held-item metadata')
assert(f.events.off(position));collectgarbage('collect');assert(weak[1]==nil)
do
    local host=f.weak[1]
    local read=host.mc.blocks
    local points=setmetatable({},{__mode='v'})
    host.mc.blocks=function(positions,properties)points[1]=positions[1];return read(positions,properties)end
    local watch=f.events.watch_blocks({{x=1,y=64,z=2}},function()end)
    assert(f.tick());collectgarbage('collect');assert(points[1])
    assert(f.events.off(watch));collectgarbage('collect')
    assert(points[1]==nil,'disconnected retained handle kept copied block positions alive')
end

-- Clearing inside delivery suppresses remaining calls and allows a quiet new sampler.
f.events.clear()
local late,late_calls=nil,0
f.events.on('healthChange',function()
    assert(f.events.clear()==2)
    late=f.events.on('healthChange',function()late_calls=late_calls+1 end)
end)
f.events.on('healthChange',function()error('clear did not suppress pending delivery')end)
assert(f.tick());f.context.health=19;assert(f.tick());assert(late and late_calls==0)
f.context.health=18;assert(f.tick());assert(late_calls==0)
f.context.health=17;assert(f.tick());assert(late_calls==1)
local watch=f.events.watch_blocks({{x=0,y=0,z=0}},function()end)
stats=f.events.stats();assert(stats.subscriptions==2 and stats.watched_blocks==1 and stats.by_event.watch_blocks==1)
assert(f.events.clear()==2);assert(not f.events.off(watch));assert(not f.events.off(late))
assert(f.events.stats().watched_blocks==0 and f.events.clear()==0 and f.opens==f.closes)
health,sidebar,held,full,position,late,watch=nil,nil,nil,nil,nil,nil,nil
f.close();collectgarbage('collect');assert(f.weak[1]==nil)
print('Event discovery, counters, clear, new player states and GC release checks passed')
