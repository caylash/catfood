jit.off() -- Match the native runtime's disabled-JIT policy for weak-reference checks.
local create=dofile('native/payload/tests/events-fixture.lua')
local f=create()
local added,removed={},{}
local a=f.events.on('nearbyEntityAdded',function(event)
    added[#added+1]=event
    event.current.name='edited'
end)
local b=f.events.on('nearbyEntityAdded',function(event)assert(event.current.name~='edited')end)
local r=f.events.on('nearbyEntityRemoved',function(event)removed[#removed+1]=event end)
local once,once_count
once_count=0;once=f.events.once('nearbyEntityAdded',function()
    assert(not f.events.off(once));once_count=once_count+1
end)
assert(f.tick());assert(f.tick());assert(#added==0 and f.reads.mobs==2 and f.reads.players==2)
f.state.mobs={{id=10,name='Pig',position={x=1,y=64,z=0}},{id=2,name='Cow'}}
f.state.players={{id=2,uuid='player-b',name='Ben'}}
assert(f.tick());assert(#added==3 and once_count==1)
assert(added[1].kind=='mob'and added[1].id==2 and added[2].id==10 and added[3].kind=='player')
f.state.mobs[1].position.x=3;f.state.mobs[2].name='Renamed';f.state.players[1].health=10
f.state.mobs={f.state.mobs[2],f.state.mobs[1]}
assert(f.tick());assert(#added==3 and #removed==0)
f.state.mobs={};f.state.players={{id=2,uuid='player-c',name='Cat'}}
assert(f.tick());assert(#removed==3 and #added==4)
assert(removed[1].id==2 and removed[2].id==10 and removed[3].uuid=='player-b')
assert(removed[2].previous.position.x==3 and removed[1].previous.name=='Renamed')
f.state.players=nil;assert(f.tick());f.state.players={};assert(f.tick());assert(#removed==3)
f.state.mobs={{id=1,name='Pig'}};f.churn='mobs';assert(f.tick());assert(f.tick());assert(#added==4)
f.context.present=false;assert(f.tick());f.context.present=true;f.state.mobs={};assert(f.tick());assert(#removed==3)
f.state.players={{id=5,uuid='player-d',name='Dee'}};f.context.player_token=2;assert(f.tick());assert(#added==4)
f.context.world_token=100;f.state.players={};assert(f.tick());assert(#removed==3)
assert(f.events.off(a)and f.events.off(b)and f.events.off(r));assert(not f.timer and not f.bridge and f.opens==f.closes)
a,b,r,once=nil,nil,nil,nil
f.close();collectgarbage('collect');assert(f.weak[1]==nil)
print('Nearby entity event checks passed')
