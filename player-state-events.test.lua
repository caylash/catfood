-- Exercise the shipped sampler with copied snapshots, without a game process.
local pulse,opened,closed=nil,0,0
local reads={player=0,inventory=0}
local context={present=true,world_present=true,player_token=1,world_token=1,uuid='p',alive=true,health=20}
local player={position={x=0,y=64,z=0},rotation={yaw=0,pitch=0},sprinting=false,sneaking=false,on_ground=true,in_water=false,in_lava=false,burning=false,using_item=false,flying=false}
local inventory={selected_slot=0,inventory={{slot=0,id=1,registry_name='minecraft:stone',count=1,damage=0}},armor={}}
local churn,missing=false,false
local function copy(value)
    if type(value)~='table'then return value end
    local result={};for key,item in pairs(value)do result[key]=copy(item)end;return result
end
__catfood_status={open=function()opened=opened+1 end,close=function()closed=closed+1 end,sample=function()return copy(context)end}
catfood={every=function(interval,callback)
    assert(interval==.1 and not pulse);pulse=callback
    return {disconnect=function()pulse=nil end}
end}
mc={player=function()
    reads.player=reads.player+1
    if churn then context.player_token=context.player_token+1;churn=false end
    if not missing then return copy(player)end
end,inventory_snapshot=function()
    reads.inventory=reads.inventory+1
    if not missing then return copy(inventory)end
end}
require=function()error('unknown module')end
dofile('native/payload/events.lua')

local legacy=events.on('healthChange',function()end)
pulse();assert(reads.player==0 and reads.inventory==0);events.off(legacy)

local messages,handles={},{}
local function listen(name,callback)
    local handle=events.on(name,callback or function(event)messages[#messages+1]={name=name,event=event}end)
    handles[#handles+1]=handle;return handle
end
local fields={{'positionChange','position'},{'rotationChange','rotation'},{'sprintingChange','sprinting'},{'sneakingChange','sneaking'},{'groundChange','on_ground'},{'waterChange','in_water'},{'lavaChange','in_lava'},{'burningChange','burning'},{'usingItemChange','using_item'},{'flyingChange','flying'}}
for _,entry in ipairs(fields)do listen(entry[1])end
local inventory_changes=0
local inv=listen('inventoryChange',function(event)
    inventory_changes=inventory_changes+1
    assert(event.current.inventory[1].count==inventory.inventory[1].count)
    event.current.inventory[1].count=999
end)
local second_inv=listen('inventoryChange',function(event)
    assert(event.current.inventory[1].count~=999) -- Copies are independent even within one sample.
end)
local held=listen('heldItemChange')
local cursor_once
cursor_once=events.once('cursorItemChange',function(event)
    assert(event.previous==false and event.current.count==2)
    assert(not events.off(cursor_once))
end)
pulse();pulse();assert(#messages==0 and inventory_changes==0 and reads.player==2 and reads.inventory==2)
player.position.x=2;player.rotation.yaw=90
for i=3,#fields do local key=fields[i][2];player[key]=not player[key]end
inventory.inventory[1].count=3
inventory.held_item=copy(inventory.inventory[1]);inventory.held_item.slot=nil
inventory.cursor_item={id=1,registry_name='minecraft:stone',count=2,damage=0}
pulse();assert(#messages==11 and inventory_changes==1 and reads.player==3 and reads.inventory==3)
for i,entry in ipairs(fields)do assert(messages[i].name==entry[1])end
assert(messages[1].event.previous.x==0 and messages[1].event.current.x==2)
assert(messages[2].event.previous.yaw==0 and messages[2].event.current.yaw==90)
assert(messages[11].event.previous==false and messages[11].event.current.count==3)
messages[1].event.current.x=-999
pulse();assert(#messages==11 and inventory_changes==1) -- Callback edits cannot change baselines.
inventory.selected_slot=1;pulse();assert(inventory_changes==1 and #messages==11)
inventory.armor={{slot=0,id=310,registry_name='minecraft:diamond_helmet',count=1,damage=0}}
pulse();assert(inventory_changes==2)
inventory.inventory[1].damage=4;pulse();assert(inventory_changes==3)
inventory.inventory[1].damage=nil;pulse();assert(inventory_changes==4) -- Removed fields also compare.
inventory.held_item=nil;pulse();assert(messages[#messages].name=='heldItemChange'and messages[#messages].event.current==false)
local cursor_events=0
local cursor=listen('cursorItemChange',function(event)assert(event.current==false);cursor_events=cursor_events+1 end)
pulse();inventory.cursor_item=nil;pulse();assert(cursor_events==1)
events.off(cursor)

local before=#messages
context.player_token=2;player.position.x=100;inventory.inventory[1].count=10
pulse();assert(#messages==before and inventory_changes==4)
context.world_token=2;player.position.x=200;pulse();assert(#messages==before)
context.uuid='replacement';player.position.x=300;pulse();assert(#messages==before)
context.present=false;pulse();context.present=true;player.position.x=400;pulse();assert(#messages==before)
missing=true;pulse();missing=false;player.position.x=500;pulse();assert(#messages==before)
churn=true;player.position.x=600;pulse();pulse();assert(#messages==before)

events.off(inv);events.off(second_inv);events.off(held)
local old_reads=reads.inventory
inventory.inventory[1].count=11;pulse();assert(reads.inventory==old_reads)
local quiet=listen('inventoryChange',function()inventory_changes=inventory_changes+1 end)
pulse();assert(inventory_changes==4)
inventory.inventory[1].count=12;pulse();assert(inventory_changes==5)

-- Newly registered listeners do not receive a change from the sample that created them.
local late,late_count=nil,0
local register=listen('positionChange',function()
    if not late then late=listen('sprintingChange',function()late_count=late_count+1 end)end
end)
pulse()
player.position.x=601;player.sprinting=not player.sprinting;pulse();assert(late and late_count==0)
player.sprinting=not player.sprinting;pulse();assert(late_count==0)
player.sprinting=not player.sprinting;pulse();assert(late_count==1)
for _,handle in ipairs(handles)do events.off(handle)end
assert(pulse==nil and opened==closed)
print('Player movement, state and inventory event checks passed')
