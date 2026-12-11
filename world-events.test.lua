-- Exercises the delivered event module without attaching to a game process.
local pulse,opened,closed,queries= nil,0,0,0
local state={present=true,world_present=true,world_token=1,player_token=1,uuid='p',alive=true,health=20}
local world={time=0,total_time=0,raining=false,thundering=false,daytime=true,difficulty={id=2,name='normal'}}
local block={id=1,metadata=0,registry_name='minecraft:stone',properties={variant='stone'}}
local churn=false
local function clone(t)
    if type(t)~='table'then return t end
    local result={};for k,v in pairs(t)do result[k]=clone(v)end;return result
end
__catfood_status={open=function()opened=opened+1 end,close=function()closed=closed+1 end,sample=function()return clone(state)end}
catfood={every=function(delay,fn)
    assert(delay==.1 and not pulse);pulse=fn
    return {disconnect=function()pulse=nil end}
end}
mc={world=function()return clone(world)end,blocks=function(positions,properties)
    queries=queries+1;assert(properties)
    local rows={};for i,p in ipairs(positions)do rows[i]=clone(block)end
    if churn then state.world_token=state.world_token+1;churn=false end
    return rows
end}
require=function()error('unknown module')end
dofile('native/payload/events.lua')
assert(require('events')==events)
local messages={}
local weather=events.on('weatherChange',function(e)messages[#messages+1]=e;e.current.raining='edited'end)
local once=0;events.once('daytimeChange',function()once=once+1 end)
local difficulty=events.on('difficultyChange',function(e)assert(e.previous.id==2 and e.current.id==3)end)
local blocks={}
local positions={{x=1,y=64,z=2},{x=3,y=64,z=4}}
local watch=events.watch_blocks(positions,function(e)blocks[#blocks+1]=e end)
positions[1].x=999 -- Registration owns a copy.
pulse();assert(#messages==0 and #blocks==0 and opened==1 and queries==1)
world.raining=true;world.daytime=false;world.difficulty.id=3
block.properties.variant='granite'
pulse();assert(#messages==1 and once==1 and #blocks==1 and #blocks[1].changes==2)
assert(blocks[1].changes[1].position.x==1 and blocks[1].changes[1].previous.properties.variant=='stone')
blocks[1].changes[1].current.properties.variant='mutated'
pulse();assert(#blocks==1 and #messages==1)
world.daytime=true;pulse();assert(once==1)
assert(events.off(difficulty) and not events.off(difficulty))
block=false;pulse();assert(blocks[2].changes[1].current==false)
block={id=0,metadata=0,registry_name='minecraft:air',properties={}}
pulse();assert(blocks[3].changes[1].previous==false)
churn=true;block.metadata=2;pulse();assert(#blocks==3)
pulse();assert(#blocks==3) -- Replacement establishes a fresh baseline.
state.present=false;pulse();state.present=true;block.metadata=3;pulse();assert(#blocks==3)
local newer
local first=events.watch_blocks({{x=1,y=0,z=1}},function()
    events.off(watch)
    newer=events.watch_blocks({{x=2,y=0,z=2}},function()error('new listener received old sample')end)
end)
pulse();block.metadata=4;pulse();assert(newer)
assert(events.off(newer) and events.off(first) and weather:disconnect() and pulse==nil and closed==1)
local function rejected(value)assert(not pcall(events.watch_blocks,value,function()end))end
rejected({});rejected({[2]={x=0,y=0,z=0}});rejected({{x=0,y=256,z=0}})
rejected({{x=0/0,y=0,z=0}});rejected({{x=math.huge,y=0,z=0}})
local many={};for i=1,128 do many[i]={x=i,y=0,z=0}end
local all=events.watch_blocks(many,function()end)
rejected({{x=0,y=0,z=0}});events.off(all)
local handles={};for i=1,32 do handles[i]=events.on('weatherChange',function()end)end
assert(not pcall(events.on,'weatherChange',function()end))
for _,handle in ipairs(handles)do events.off(handle)end
assert(not pcall(events.off,{}))
assert(not pcall(events.on,'blockWatch',function()end))
local health_changes=0
local health=events.on('healthChange',function(e)
    assert(e.previous==20 and e.current==15);health_changes=health_changes+1
end)
pulse();state.health=15;pulse();assert(health_changes==1);events.off(health)
catfood.every=function()error('no timer slots')end
assert(not pcall(events.watch_blocks,{{x=0,y=0,z=0}},function()end))
assert(opened==closed and pulse==nil)
print('World events and block watcher checks passed')
