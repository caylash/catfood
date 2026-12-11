local native=__catfood_status
__catfood_status=nil
local active,known={},setmetatable({},{__mode='k'})
local timer,previous,dead
local count,serial=0,0
local listeners={}
local watched_blocks=0
local world_events={weatherChange=true,daytimeChange=true,difficultyChange=true}
local player_fields={{'positionChange','position'},{'rotationChange','rotation'},{'sprintingChange','sprinting'},{'sneakingChange','sneaking'},{'groundChange','on_ground'},{'waterChange','in_water'},{'lavaChange','in_lava'},{'burningChange','burning'},{'usingItemChange','using_item'},{'flyingChange','flying'},{'velocityChange','velocity'},{'airChange','air'},{'absorptionChange','absorption'},{'maxHealthChange','max_health'},{'sleepingChange','sleeping'}}
local player_events={}
local player_key_events={}
local inventory_events={inventoryChange=true,heldItemChange=true,cursorItemChange=true}
local scoreboard_events={scoreboardChange=true,sidebarChange=true}
local tab_events={tabPlayerAdded=true,tabPlayerRemoved=true,tabPlayerChanged=true}
local environment_events={biomeChange=true,lightChange=true}
local nearby_events={nearbyEntityAdded=true,nearbyEntityRemoved=true}
local scalar={{'healthChange','health'},{'hungerChange','hunger'},{'armorChange','armor'},{'experienceChange','experience'},{'levelChange','level'},{'hotbarSelectionChange','hotbar'}}
local supported={effectAdded=true,effectChanged=true,effectRemoved=true,death=true,respawn=true}
for _,entry in ipairs(scalar)do supported[entry[1]]=true end
for name in pairs(world_events)do supported[name]=true end
for _,entry in ipairs(player_fields)do player_events[entry[1]]=true;player_key_events[entry[2]]=entry[1];supported[entry[1]]=true end
for name in pairs(inventory_events)do supported[name]=true end
for name in pairs(scoreboard_events)do supported[name]=true end
for name in pairs(tab_events)do supported[name]=true end
for name in pairs(environment_events)do supported[name]=true end
for name in pairs(nearby_events)do supported[name]=true end
supported.targetBlockChange=true;supported.targetEntityChange=true
local function wanted(group)
    for name in pairs(group)do if listeners[name]then return true end end
    return false
end
local function prune(snapshot)
    if not snapshot then return end
    if not wanted(world_events)then snapshot.world=nil end
    if not listeners.effectAdded and not listeners.effectChanged and not listeners.effectRemoved then snapshot.effects=nil end
    local environment=wanted(environment_events)
    if not wanted(player_events)and not environment then snapshot.player_snapshot=nil
    elseif snapshot.player_snapshot then
        for key in pairs(snapshot.player_snapshot)do
            if not listeners[player_key_events[key]]and not(key=='position'and environment)then snapshot.player_snapshot[key]=nil end
        end
    end
    if not wanted(environment_events)then snapshot.environment=nil end
    if not wanted(inventory_events)then snapshot.inventory_snapshot=nil
    elseif snapshot.inventory_snapshot then
        local inventory=snapshot.inventory_snapshot
        if not listeners.inventoryChange then inventory.inventory=nil;inventory.armor=nil end
        if not listeners.heldItemChange then inventory.held_item=nil end
        if not listeners.cursorItemChange then inventory.cursor_item=nil end
    end
    if not wanted(scoreboard_events)then snapshot.scoreboard_snapshot=nil
    elseif not listeners.scoreboardChange and snapshot.scoreboard_snapshot then
        snapshot.scoreboard_snapshot={sidebar=snapshot.scoreboard_snapshot.sidebar}
    end
    if not wanted(tab_events)then snapshot.tab_snapshot=nil end
    if not wanted(nearby_events)then snapshot.nearby_snapshot=nil end
    if not listeners.targetBlockChange then snapshot.target_block=nil end
    if not listeners.targetEntityChange then snapshot.target_entity=nil end
end
local function idle()
    if count~=0 then return end
    if timer then timer:disconnect();timer=nil end
    previous,dead=nil,nil
    native.close()
end
local function remove(record)
    if not active[record]then return false end
    active[record]=nil;record.callback=nil;count=count-1
    listeners[record.event]=listeners[record.event]-1
    if listeners[record.event]==0 then listeners[record.event]=nil end
    watched_blocks=watched_blocks-(record.blocks and #record.blocks or 0)
    record.baseline=nil;record.blocks=nil;record.world_token=nil
    prune(previous);idle();return true
end
local function copy(value)
    local result={}
    for key,item in next,value do result[key]=type(item)=='table'and copy(item)or item end
    return result
end
local function equal(a,b)
    if type(a)~='table'or type(b)~='table'then return a==b end
    for key,value in next,a do if not equal(value,b[key])then return false end end
    for key in next,b do if a[key]==nil then return false end end
    return true
end
local function pulse()
    if count==0 then return end
    local audience,effects,world_needed,positions,block_records={},false,false,{},{}
    local player_needed,inventory_needed=false,false
    local scoreboard_needed,tab_needed=false,false
    local biome_needed,light_needed,target_block_needed,target_entity_needed=false,false,false,false
    local nearby_needed=false
    local records={}
    for record in next,active do records[#records+1]=record end
    table.sort(records,function(a,b)return a.order<b.order end)
    for _,record in ipairs(records)do
        effects=effects or record.effect
        world_needed=world_needed or world_events[record.event]
        player_needed=player_needed or player_events[record.event]or environment_events[record.event]
        inventory_needed=inventory_needed or inventory_events[record.event]
        scoreboard_needed=scoreboard_needed or scoreboard_events[record.event]
        tab_needed=tab_needed or tab_events[record.event]
        biome_needed=biome_needed or record.event=='biomeChange'
        light_needed=light_needed or record.event=='lightChange'
        target_block_needed=target_block_needed or record.event=='targetBlockChange'
        target_entity_needed=target_entity_needed or record.event=='targetEntityChange'
        nearby_needed=nearby_needed or nearby_events[record.event]
        if record.blocks then
            block_records[#block_records+1]=record
            for _,position in ipairs(record.blocks)do positions[#positions+1]=position end
        end
        if record.ready then audience[#audience+1]=record end
        record.ready=true
    end
    local current=native.sample(effects)
    local world=current.present and world_needed and mc.world() or nil
    local blocks=current.present and #positions>0 and mc.blocks(positions,true)or nil
    current.player_snapshot=current.present and player_needed and mc.player()or nil
    current.inventory_snapshot=current.present and inventory_needed and mc.inventory_snapshot()or nil
    current.scoreboard_snapshot=current.present and scoreboard_needed and mc.scoreboard()or nil
    current.tab_snapshot=current.present and tab_needed and mc.tab_list()or nil
    if current.present and nearby_needed then
        local mobs,players=mc.mobs(64),mc.players(64)
        if mobs and players then
            current.nearby_snapshot={}
            for _,group in ipairs({{kind='mob',rows=mobs},{kind='player',rows=players}})do
                for _,entity in ipairs(group.rows)do
                    local key=group.kind..':'..(entity.uuid or '')..':'..entity.id
                    current.nearby_snapshot[key]={kind=group.kind,id=entity.id,uuid=entity.uuid,snapshot=entity}
                end
            end
        end
    end
    if current.present then
        if target_block_needed then current.target_block=mc.target_block()or false end
        if target_entity_needed then current.target_entity=mc.target_entity()or false end
        if (biome_needed or light_needed)and current.player_snapshot then
            local pos=current.player_snapshot.position
            local x,y,z=math.floor(pos.x),math.max(0,math.min(255,math.floor(pos.y))),math.floor(pos.z)
            if x>=-30000000 and x<=29999999 and z>=-30000000 and z<=29999999 then
                local environment={position={x=x,y=y,z=z}}
                if biome_needed then environment.biome=mc.biome(x,y,z)or false end
                if light_needed then environment.light=mc.light(x,y,z)or false end
                current.environment=environment
            end
        end
    end
    prune(current)
    -- Separate snapshot calls can straddle a world replacement; discard that sample.
    if current.present and(world_needed or #positions>0 or player_needed or inventory_needed or scoreboard_needed or tab_needed or target_block_needed or target_entity_needed or nearby_needed)then
        local after=native.sample(false)
        if after.present~=current.present or after.world_token~=current.world_token or after.player_token~=current.player_token or after.uuid~=current.uuid then
            previous,dead=nil,nil
            for _,record in ipairs(block_records)do record.baseline=nil end
            return
        end
    end
    local messages={}
    local function emit(name,payload)
        if listeners[name]then messages[#messages+1]={name=name,payload=payload}end
    end
    if world and previous and previous.world and previous.world_token==current.world_token then
        local before=previous.world
        if before.raining~=world.raining or before.thundering~=world.thundering then
            emit('weatherChange',{previous={raining=before.raining,thundering=before.thundering},current={raining=world.raining,thundering=world.thundering}})
        end
        if before.daytime~=world.daytime then emit('daytimeChange',{previous=before.daytime,current=world.daytime})end
        if before.difficulty.id~=world.difficulty.id or before.difficulty.name~=world.difficulty.name then
            emit('difficultyChange',{previous=before.difficulty,current=world.difficulty})
        end
    end
    current.world=world
    local offset=0
    for _,record in ipairs(block_records)do
        local baseline,changes={},{}
        for index,position in ipairs(record.blocks)do
            local value=blocks and blocks[offset+index]or false
            baseline[index]=value
            local before=record.baseline and record.baseline[index]
            if before~=nil and record.world_token==current.world_token and blocks then
                local changed=type(before)~=type(value)
                if type(before)=='table'and type(value)=='table'then
                    changed=before.id~=value.id or before.metadata~=value.metadata or before.registry_name~=value.registry_name
                    for key,item in pairs(before.properties or {})do if (value.properties or {})[key]~=item then changed=true end end
                    for key,item in pairs(value.properties or {})do if (before.properties or {})[key]~=item then changed=true end end
                end
                if changed then changes[#changes+1]={index=index,position=position,previous=before,current=value}end
            end
        end
        offset=offset+#record.blocks
        record.baseline=blocks and baseline or nil;record.world_token=current.world_token
        if #changes>0 then messages[#messages+1]={target=record,payload={changes=changes}}end
    end
    if not current.world_present or dead and dead.world~=current.world_token then dead=nil end
    if current.present then
        local same=previous and previous.present and previous.player_token==current.player_token and previous.world_token==current.world_token and previous.uuid==current.uuid
        if same then
            for _,entry in ipairs(scalar)do
                local name,key=entry[1],entry[2]
                if current[key]~=previous[key]then emit(name,{previous=previous[key],current=current[key]})end
            end
            if previous.alive and not current.alive then emit('death',{})end
            if previous.player_snapshot and current.player_snapshot then
                for _,entry in ipairs(player_fields)do
                    local name,key=entry[1],entry[2]
                    local before,value=previous.player_snapshot[key],current.player_snapshot[key]
                    if not equal(before,value)then emit(name,{previous=before,current=value})end
                end
            end
            if previous.inventory_snapshot and current.inventory_snapshot then
                local before,value=previous.inventory_snapshot,current.inventory_snapshot
                if not equal(before.inventory,value.inventory)or not equal(before.armor,value.armor)then
                    emit('inventoryChange',{previous={inventory=before.inventory,armor=before.armor},current={inventory=value.inventory,armor=value.armor}})
                end
                if not equal(before.held_item,value.held_item)then emit('heldItemChange',{previous=before.held_item or false,current=value.held_item or false})end
                if not equal(before.cursor_item,value.cursor_item)then emit('cursorItemChange',{previous=before.cursor_item or false,current=value.cursor_item or false})end
            end
        end
        if current.alive then
            if dead and dead.uuid==current.uuid then emit('respawn',{})end
            dead=nil
        else dead={world=current.world_token,uuid=current.uuid}end
        if same and previous.effects and current.effects then
            local old,new={},{}
            for _,effect in ipairs(previous.effects)do old[effect.id]=effect end
            for _,effect in ipairs(current.effects)do new[effect.id]=effect end
            for _,effect in ipairs(previous.effects)do
                if not new[effect.id]then emit('effectRemoved',{id=effect.id,name=effect.name,effect=effect.registry_name,previous=effect})end
            end
            for _,effect in ipairs(current.effects)do
                if not old[effect.id]then emit('effectAdded',{id=effect.id,name=effect.name,effect=effect.registry_name,current=effect})end
            end
            for _,effect in ipairs(current.effects)do
                local before=old[effect.id]
                if before and (before.amplifier~=effect.amplifier or before.ambient~=effect.ambient or before.particles~=effect.particles or before.name~=effect.name or before.registry_name~=effect.registry_name or effect.duration>before.duration)then
                    emit('effectChanged',{id=effect.id,name=effect.name,effect=effect.registry_name,previous=before,current=effect})
                end
            end
        end
        if same and previous.scoreboard_snapshot and current.scoreboard_snapshot then
            local before,value=previous.scoreboard_snapshot,current.scoreboard_snapshot
            if not equal(before,value)then emit('scoreboardChange',{previous=before,current=value})end
            if not equal(before.sidebar,value.sidebar)then emit('sidebarChange',{previous=before.sidebar or false,current=value.sidebar or false})end
        end
        if same and previous.tab_snapshot and current.tab_snapshot then
            local old,new,ids={},{},{}
            for _,entry in ipairs(previous.tab_snapshot)do old[entry.uuid]=entry;ids[#ids+1]=entry.uuid end
            for _,entry in ipairs(current.tab_snapshot)do
                new[entry.uuid]=entry
                if not old[entry.uuid]then ids[#ids+1]=entry.uuid end
            end
            table.sort(ids)
            for _,uuid in ipairs(ids)do
                if old[uuid]and not new[uuid]then emit('tabPlayerRemoved',{uuid=uuid,previous=old[uuid]})end
            end
            for _,uuid in ipairs(ids)do
                if new[uuid]and not old[uuid]then emit('tabPlayerAdded',{uuid=uuid,current=new[uuid]})end
            end
            for _,uuid in ipairs(ids)do
                if old[uuid]and new[uuid]and not equal(old[uuid],new[uuid])then
                    emit('tabPlayerChanged',{uuid=uuid,previous=old[uuid],current=new[uuid]})
                end
            end
        end
        if same then
            if previous.target_block~=nil and current.target_block~=nil then
                local before,value=previous.target_block,current.target_block
                if type(before)~=type(value)or type(value)=='table'and(before.x~=value.x or before.y~=value.y or before.z~=value.z or before.face~=value.face)then
                    emit('targetBlockChange',{previous=before,current=value})
                end
            end
            if previous.target_entity~=nil and current.target_entity~=nil then
                local before,value=previous.target_entity,current.target_entity
                if type(before)~=type(value)or type(value)=='table'and before.id~=value.id then
                    emit('targetEntityChange',{previous=before,current=value})
                end
            end
            if previous.environment and current.environment then
                local before,value=previous.environment,current.environment
                for _,entry in ipairs({{'biomeChange','biome'},{'lightChange','light'}})do
                    local name,key=entry[1],entry[2]
                    if before[key]~=nil and value[key]~=nil and not equal(before[key],value[key])then
                        emit(name,{previous=before[key],current=value[key],previous_position=before.position,position=value.position})
                    end
                end
            end
        end
        if same and previous.nearby_snapshot and current.nearby_snapshot then
            local old,new,ids=previous.nearby_snapshot,current.nearby_snapshot,{}
            for key in pairs(old)do ids[#ids+1]=key end
            for key in pairs(new)do if not old[key]then ids[#ids+1]=key end end
            table.sort(ids,function(a,b)
                local x,y=new[a]or old[a],new[b]or old[b]
                if x.kind~=y.kind then return x.kind<y.kind end
                if x.id~=y.id then return x.id<y.id end
                return (x.uuid or '')<(y.uuid or '')
            end)
            for _,key in ipairs(ids)do
                local entry=old[key]
                if entry and not new[key]then emit('nearbyEntityRemoved',{kind=entry.kind,id=entry.id,uuid=entry.uuid,previous=entry.snapshot})end
            end
            for _,key in ipairs(ids)do
                local entry=new[key]
                if entry and not old[key]then emit('nearbyEntityAdded',{kind=entry.kind,id=entry.id,uuid=entry.uuid,current=entry.snapshot})end
            end
        end
    end
    previous=current
    prune(previous)
    for _,message in ipairs(messages)do
        for _,record in ipairs(audience)do
            if active[record]and(message.target==record or not message.target and record.event==message.name)then
                local fn=record.callback
                if record.once then remove(record)end
                fn(copy(message.payload))
            end
        end
    end
end
local function subscribe(event,callback,once,blocks)
    if type(event)~='string'or not supported[event]and not blocks then error('unsupported game event',3)end
    if type(callback)~='function'then error('event callback must be a function',3)end
    if count>=32 then error('event subscription limit reached (32)',3)end
    if not timer then
        native.open()
        local ok,result=pcall(catfood.every,.1,pulse)
        if not ok then native.close();error(result,0)end
        timer=result
    end
    serial=serial+1
    local record={event=event,callback=callback,once=once,blocks=blocks,effect=event=='effectAdded'or event=='effectChanged'or event=='effectRemoved',order=serial,ready=false}
    local handle={disconnect=function()return remove(record)end}
    active[record]=true;known[handle]=record;count=count+1
    listeners[event]=(listeners[event]or 0)+1
    watched_blocks=watched_blocks+(blocks and #blocks or 0)
    return handle
end
events={}
function events.on(event,callback)return subscribe(event,callback,false)end
function events.once(event,callback)return subscribe(event,callback,true)end
function events.names()
    local names={};for name in pairs(supported)do names[#names+1]=name end
    table.sort(names);return names
end
function events.stats()
    local counts={}
    for name,total in pairs(listeners)do counts[name=='blockWatch'and 'watch_blocks'or name]=total end
    return {subscriptions=count,watched_blocks=watched_blocks,sampling=timer~=nil,by_event=counts}
end
function events.clear()
    local removed=count
    for record in next,active do remove(record)end
    return removed
end
function events.watch_blocks(positions,callback)
    if type(positions)~='table'then error('positions must be a dense array',2)end
    local copied,size={},0
    for key in pairs(positions)do
        if type(key)~='number'or key%1~=0 or key<1 or key>128 then error('positions must be a dense array of 1 to 128 positions',2)end
        size=size+1
    end
    if size<1 or watched_blocks+size>128 then error('block watch limit reached (128 positions per script)',2)end
    for i=1,size do
        local position=positions[i]
        if type(position)~='table'then error('positions must be a dense array',2)end
        local point={}
        for _,axis in ipairs({'x','y','z'})do
            local value=position[axis]
            local low,high=axis=='y'and 0 or -30000000,axis=='y'and 255 or 29999999
            if type(value)~='number'or value~=value or value%1~=0 or value<low or value>high then error('invalid block coordinate '..axis,2)end
            point[axis]=value
        end
        copied[i]=point
    end
    return subscribe('blockWatch',callback,false,copied)
end
function events.off(handle)
    local record=type(handle)=='table'and known[handle]
    if not record then error('expected an event subscription from this script',2)end
    return remove(record)
end
local module,previous_require=events,require
function require(name)if name=='events'then return module end;return previous_require(name)end
