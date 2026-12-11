-- Standalone fixture benchmark; JNI and Minecraft scheduling are not measured.
jit.off()
local create=dofile('native/payload/tests/events-fixture.lua')
local source,scenario=assert(arg[1]),assert(arg[2])
local dense=scenario:find('dense')~=nil
local entities=scenario:find('entities')~=nil or scenario=='eight_scripts'
local churn=scenario:find('churn')~=nil
local legacy=scenario=='legacy'
local sidebar_only=scenario=='dense_sidebar'
local held_only=scenario=='dense_held'
local entity_only=scenario:find('entities_')==1
local scripts=scenario=='eight_scripts'and 8 or 1
local iterations=legacy and 10000 or held_only and 2000 or dense and(churn and 12 or 24)or entity_only and(churn and 120 or 500)or 250
local batch=legacy and 1000 or held_only and 100 or dense and 2 or 10
local fixtures={}
local function populate(f)
    local n=dense and 4096 or 32
    for i=1,n do f.state.tab_list[i]={uuid=string.format('00000000-0000-0000-0000-%012d',i),name='Player '..i,ping=i,game_mode='survival',game_mode_id=0}end
    local objectives=dense and 128 or 2
    local per=dense and 32 or 8
    for i=1,objectives do
        local scores={}
        for j=1,per do scores[j]={name='Score '..j,value=j,text='Score '..j,team='Team '..i}end
        f.state.scoreboard.objectives[i]={name='Objective '..i,display_name='Objective '..i,scores=scores}
        local members={};for j=1,per do members[j]='Player '..i..'-'..j end
        f.state.scoreboard.teams[i]={name='Team '..i,display_name='Team '..i,prefix='',suffix='',color='red',color_index=12,friendly_fire=false,see_invisible=true,members=members}
    end
    f.state.scoreboard.displays={{slot=1,objective='Objective 1'}}
    local lines={};for i=1,math.min(15,per)do lines[i]=f.state.scoreboard.objectives[1].scores[i]end
    f.state.scoreboard.sidebar={slot=1,objective='Objective 1',title='Scoreboard',lines=lines}
    for i=1,36 do f.state.inventory_snapshot.inventory[i]={slot=i-1,id=1,registry_name='minecraft:stone',name='Stone',count=64,damage=0}end
    f.state.inventory_snapshot.held_item={id=1,registry_name='minecraft:stone',name='Stone',count=64,damage=0}
    for i=1,(dense and 256 or 8)do f.state.effects[i]={id=i,name='Effect '..i,amplifier=0,duration=100,ambient=false,particles=true}end
    local count=(dense or entity_only)and 128 or 16
    for i=1,count do
        local record={id=i,name='Mob '..i,position={x=i%32,y=64,z=0},distance=i%32,health=20,max_health=20,bounds={min_x=0,min_y=64,min_z=0,max_x=1,max_y=65,max_z=1},type_name='Pig',class_name='FixtureMob'}
        f.state.mobs[i]=record
        local player={};for key,value in pairs(record)do player[key]=value end
        player.id=i+1000;player.uuid=string.format('00000000-0000-0000-0001-%012d',i);player.name='Nearby '..i;f.state.players[i]=player
    end
end
local function subscribe(f)
    if legacy then f.listen('healthChange');return end
    if sidebar_only then f.listen('sidebarChange');return end
    if held_only then f.listen('heldItemChange');return end
    if not entity_only then
        for _,name in ipairs({'healthChange','weatherChange','positionChange','sprintingChange','inventoryChange','heldItemChange','cursorItemChange','scoreboardChange','sidebarChange','tabPlayerChanged','targetBlockChange','targetEntityChange','biomeChange','lightChange','effectChanged'})do f.listen(name)end
        local positions={};for i=1,(dense and 128 or 16)do positions[i]={x=i,y=64,z=0}end
        f.events.watch_blocks(positions,function()f.deliveries=f.deliveries+1 end)
    end
    if entities then f.listen('nearbyEntityAdded');f.listen('nearbyEntityRemoved')end
end
for i=1,scripts do local f=create(source);populate(f);subscribe(f);fixtures[i]=f;assert(f.tick())end
local function mutate(f,tick)
    if not churn and not scenario:find('mixed')and scenario~='eight_scripts'then return end
    f.context.health=19+tick%2;f.state.player.position.x=tick%32
    f.state.world.raining=tick%2==1;f.state.light=tick%16;f.state.blocks.metadata=tick%2
    f.state.inventory_snapshot.inventory[1].count=1+tick%64
    for _,entry in ipairs(f.state.tab_list)do entry.ping=entry.ping+1 end
    for _,objective in ipairs(f.state.scoreboard.objectives)do objective.scores[1].value=tick end
    if churn then
        local offset=tick%2*10000
        for i,entry in ipairs(f.state.mobs)do entry.id=i+offset end
        for i,entry in ipairs(f.state.players)do entry.id=i+1000+offset end
    end
end
-- Warm the exact paths before taking heap and timing measurements.
for tick=1,10 do for _,f in ipairs(fixtures)do mutate(f,tick);assert(f.tick())end end
collectgarbage('collect')
local start_heap=collectgarbage('count')
local observed_heap=start_heap
local times,total={},0
for first=1,iterations,batch do
    local count=math.min(batch,iterations-first+1)
    local started=os.clock()
    for tick=first,first+count-1 do for _,f in ipairs(fixtures)do mutate(f,tick);assert(f.tick())end end
    local elapsed=(os.clock()-started)*1000
    total=total+elapsed;times[#times+1]=elapsed/count
    observed_heap=math.max(observed_heap,collectgarbage('count'))
end
collectgarbage('collect')
local retained=collectgarbage('count')
-- Quantify allocation volume separately; no GC policy is changed in production.
collectgarbage('stop')
local allocation_start=collectgarbage('count')
local allocation_cycles=dense and 2 or 10
for tick=1,allocation_cycles do for _,f in ipairs(fixtures)do mutate(f,tick);assert(f.tick())end end
local allocated=(collectgarbage('count')-allocation_start)/allocation_cycles
collectgarbage('restart');collectgarbage('collect')
local deliveries,queries=0,0
for _,f in ipairs(fixtures)do
    deliveries=deliveries+f.deliveries
    for name,count in pairs(f.reads)do if name~='status'then queries=queries+count end end
    f.close('benchmark complete');assert(f.opens==f.closes)
end
fixtures=nil;collectgarbage('collect')
table.sort(times)
print(string.format('{"scripts":%d,"cycles":%d,"allocation_probe_cycles":%d,"allocated_kib_per_cycle":%.3f,"mean_ms_per_cycle":%.6f,"p95_batch_ms_per_cycle":%.6f,"max_batch_ms_per_cycle":%.6f,"start_heap_kib":%.3f,"retained_heap_kib":%.3f,"observed_heap_kib":%.3f,"closed_heap_kib":%.3f,"deliveries_including_warmup_and_probe":%d,"fixture_query_units_including_warmup_and_probe":%d}',scripts,iterations,allocation_cycles,allocated,total/iterations,times[math.ceil(#times*.95)],times[#times],start_heap,retained,observed_heap,collectgarbage('count'),deliveries,queries))
