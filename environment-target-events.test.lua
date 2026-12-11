-- Check the shipped sampler without attaching to a game process.
local pulse,opened,closed=nil,0,0
local reads={player=0,biome=0,light=0,block=0,entity=0}
local context={present=true,world_present=true,player_token=1,world_token=1,uuid='local',alive=true}
local player={position={x=-.2,y=64.9,z=2.8}}
local biome={id=1,name='Plains',temperature=.8,rainfall=.4}
local light=0
local block,entity=nil,nil
local missing,churn=false,false
local sampled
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
    if not missing then return copy(player)end
end,biome=function(x,y,z)
    reads.biome=reads.biome+1;sampled={x=x,y=y,z=z};assert(y>=0 and y<=255)
    return copy(biome)
end,light=function(x,y,z)
    reads.light=reads.light+1;assert(y>=0 and y<=255)
    return light
end,target_block=function()
    reads.block=reads.block+1
    if churn then context.world_token=context.world_token+1;churn=false end
    return copy(block)
end,target_entity=function()reads.entity=reads.entity+1;return copy(entity)end}
require=function()error('unknown module')end
dofile('native/payload/events.lua')
local health=events.on('healthChange',function()end)
pulse();for _,count in pairs(reads)do assert(count==0)end;events.off(health)

local handles,changes={},{}
local function listen(name,callback)
    changes[name]=changes[name]or {}
    local handle=events.on(name,callback or function(event)table.insert(changes[name],event)end)
    handles[#handles+1]=handle;return handle
end
local target_block=listen('targetBlockChange',function(event)
    table.insert(changes.targetBlockChange,copy(event))
    if event.current then event.current.x=999 end
end)
local block_second=listen('targetBlockChange',function(event)assert(not event.current or event.current.x~=999)end)
local target_entity=listen('targetEntityChange')
local biome_watch=listen('biomeChange',function(event)
    table.insert(changes.biomeChange,copy(event))
    if event.current then event.current.name='edited' end
end)
local biome_second=listen('biomeChange',function(event)assert(not event.current or event.current.name~='edited')end)
local light_watch=listen('lightChange')
local position_watch=listen('positionChange')
local once,once_count
once_count=0
once=events.once('targetEntityChange',function(event)
    assert(not events.off(once)and event.previous==false and event.current.id==1);once_count=once_count+1
end)
pulse();pulse()
assert(sampled.x==-1 and sampled.y==64 and sampled.z==2)
for _,count in pairs(reads)do assert(count==2)end
for _,messages in pairs(changes)do assert(#messages==0)end
block={x=0,y=64,z=3,face='north',hit_position={x=.2,y=64.5,z=3}}
entity={id=1,name='Pig',position={x=1,y=64,z=1},distance=1}
biome={id=2,name='Desert',temperature=2,rainfall=0};light=7
pulse()
assert(#changes.targetBlockChange==1 and changes.targetBlockChange[1].previous==false)
assert(#changes.targetEntityChange==1 and once_count==1)
assert(#changes.biomeChange==1 and changes.biomeChange[1].previous.id==1 and changes.biomeChange[1].current.id==2)
assert(#changes.lightChange==1 and changes.lightChange[1].previous==0 and changes.lightChange[1].current==7)
assert(changes.biomeChange[1].position.x==-1)
block.hit_position.x=.9;entity.position.x=2;entity.name='Still the same entity'
pulse();assert(#changes.targetBlockChange==1 and #changes.targetEntityChange==1 and #changes.biomeChange==1)
block.face='up';entity.id=2;pulse()
assert(#changes.targetBlockChange==2 and changes.targetBlockChange[2].previous.hit_position.x==.9)
assert(#changes.targetEntityChange==2 and changes.targetEntityChange[2].previous.name=='Still the same entity')
block.x=1;pulse();assert(#changes.targetBlockChange==3)
block=nil;entity=nil;biome=nil;light=nil;pulse()
assert(changes.targetBlockChange[4].current==false and changes.targetEntityChange[3].current==false)
assert(changes.biomeChange[2].current==false and changes.lightChange[2].current==false)
biome={id=2,name='Desert',temperature=2,rainfall=0};light=0;pulse()
assert(changes.biomeChange[3].previous==false and changes.lightChange[3].current==0)
player.position.x=1.5;pulse();assert(#changes.biomeChange==3 and #changes.lightChange==3)
player.position.y=999;pulse();assert(sampled.y==255)
player.position.y=-5;pulse();assert(sampled.y==0)
local biome_reads,light_reads=reads.biome,reads.light
player.position.x=30000000;pulse();assert(reads.biome==biome_reads and reads.light==light_reads)
player.position.x=0;biome.name='New name';light=10;pulse()
assert(#changes.biomeChange==3 and #changes.lightChange==3) -- Reentry is a fresh baseline.
missing=true;pulse();missing=false;light=11;pulse();assert(#changes.lightChange==3)

local function counts()return #changes.targetBlockChange,#changes.targetEntityChange,#changes.biomeChange,#changes.lightChange end
local a,b,c,d=counts()
block={x=2,y=0,z=0,face='west'};entity={id=3};light=12
churn=true;pulse();pulse();assert(a==#changes.targetBlockChange and b==#changes.targetEntityChange and d==#changes.lightChange)
context.player_token=2;block=nil;entity=nil;light=13;pulse()
assert(a==#changes.targetBlockChange and b==#changes.targetEntityChange and d==#changes.lightChange)
context.uuid='replacement';biome.name='Other';pulse();assert(c==#changes.biomeChange)
context.present=false
local old_reads=copy(reads);pulse();for key,value in pairs(reads)do assert(value==old_reads[key])end
context.present=true;light=14;pulse();assert(d==#changes.lightChange)

events.off(target_block);events.off(block_second);events.off(target_entity);events.off(biome_watch);events.off(biome_second);events.off(position_watch)
old_reads=copy(reads);pulse()
assert(reads.block==old_reads.block and reads.entity==old_reads.entity and reads.biome==old_reads.biome)
assert(reads.player==old_reads.player+1 and reads.light==old_reads.light+1)
local fail_watch=listen('lightChange',function()error('expected callback failure')end)
pulse();light=15;local ok,why=pcall(pulse);assert(not ok and why:find('expected callback failure',1,true))
for _,handle in ipairs(handles)do events.off(handle)end
assert(pulse==nil and opened==closed)
print('Biome, light and crosshair target event checks passed')
