-- Run the delivered event module against copied, bounded snapshot fixtures.
local pulse,opened,closed=nil,0,0
local reads={board=0,tab=0}
local context={present=true,world_present=true,player_token=1,world_token=1,uuid='local',alive=true}
local board={objectives={},teams={},displays={}}
local roster={{uuid='a',name='Ada',ping=10},{uuid='b',name='Ben',ping=20}}
local missing,churn=false,false
local function copy(value)
    if type(value)~='table'then return value end
    local result={};for key,item in pairs(value)do result[key]=copy(item)end;return result
end
__catfood_status={open=function()opened=opened+1 end,close=function()closed=closed+1 end,sample=function()return copy(context)end}
catfood={every=function(interval,callback)
    assert(interval==.1 and not pulse);pulse=callback
    return {disconnect=function()pulse=nil end}
end}
mc={scoreboard=function()
    reads.board=reads.board+1
    if not missing then return copy(board)end
end,tab_list=function()
    reads.tab=reads.tab+1
    if churn then context.world_token=context.world_token+1;churn=false end
    if not missing then return copy(roster)end
end}
require=function()error('unknown module')end
dofile('native/payload/events.lua')
local health=events.on('healthChange',function()end)
pulse();assert(reads.board==0 and reads.tab==0);events.off(health)

local handles,messages={},{}
local function listen(name,callback)
    local handle=events.on(name,callback or function(event)messages[#messages+1]={name=name,event=event}end)
    handles[#handles+1]=handle;return handle
end
local board_count,sidebar_count=0,0
local board_watch=listen('scoreboardChange',function(event)
    board_count=board_count+1
    assert(event.current.teams[1].name==board.teams[1].name)
    event.current.teams[1].name='edited'
end)
local board_second=listen('scoreboardChange',function(event)assert(event.current.teams[1].name~='edited')end)
local sidebar_watch=listen('sidebarChange',function(event)
    sidebar_count=sidebar_count+1
    if sidebar_count==1 then assert(event.previous==false and event.current.title=='Status')end
    if sidebar_count==2 then assert(event.previous.title=='Status'and event.current==false)end
end)
local removed=listen('tabPlayerRemoved')
local added=listen('tabPlayerAdded',function(event)
    messages[#messages+1]={name='tabPlayerAdded',event=copy(event)}
    event.current.name='edited'
end)
local added_second=listen('tabPlayerAdded',function(event)assert(event.current.name~='edited')end)
local changed=listen('tabPlayerChanged')
local once,once_count
once_count=0
once=events.once('tabPlayerAdded',function(event)
    assert(not events.off(once)and event.uuid=='c');once_count=once_count+1
end)
pulse();pulse();assert(#messages==0 and board_count==0 and reads.board==2 and reads.tab==2)
roster={roster[2],roster[1]};pulse();assert(#messages==0) -- Ordering alone is not a roster change.
board.teams={{name='red',members={'Ada'}}}
board.sidebar={title='Status',lines={{name='Ada',value=1}}}
roster={{uuid='d',name='Dee',ping=0},{uuid='a',name='Ada',ping=-1,display_name='Captain Ada'},{uuid='c',name='Cat',ping=5}}
pulse();assert(board_count==1 and sidebar_count==1 and once_count==1)
assert(#messages==4 and messages[1].name=='tabPlayerRemoved'and messages[1].event.uuid=='b')
assert(messages[2].name=='tabPlayerAdded'and messages[2].event.uuid=='c')
assert(messages[3].name=='tabPlayerAdded'and messages[3].event.uuid=='d')
assert(messages[4].name=='tabPlayerChanged'and messages[4].event.uuid=='a')
assert(messages[4].event.previous.ping==10 and messages[4].event.current.ping==-1)
messages[4].event.current.ping=999
local count=#messages;pulse();assert(#messages==count and board_count==1 and once_count==1)
board.teams[1].display_name='Red Team';pulse();assert(board_count==2 and sidebar_count==1)
board.sidebar=nil;pulse();assert(board_count==3 and sidebar_count==2)
roster[2].display_name=nil;pulse();assert(#messages==count+1 and messages[#messages].event.current.display_name==nil)
roster={};pulse();assert(#messages==count+4)
assert(messages[count+2].event.uuid=='a'and messages[count+3].event.uuid=='c'and messages[count+4].event.uuid=='d')
count=#messages;pulse();assert(#messages==count) -- Empty rosters remain valid baselines.
roster={{uuid='z',name='Zoe',ping=0}};pulse();assert(#messages==count+1 and messages[#messages].event.uuid=='z')

-- Missing snapshots and replaced contexts establish a quiet new baseline.
count=#messages
missing=true;pulse();missing=false;roster={};pulse();assert(#messages==count)
roster={{uuid='a',name='Ada',ping=0}};context.player_token=2;pulse();assert(#messages==count)
roster={};context.world_token=2;pulse();assert(#messages==count)
context.uuid='replacement';roster={{uuid='b',name='Ben',ping=0}};pulse();assert(#messages==count)
context.present=false;pulse();context.present=true;roster={};pulse();assert(#messages==count)
roster={{uuid='c',name='Cat',ping=0}};churn=true;pulse();pulse();assert(#messages==count)

events.off(board_watch);events.off(board_second);events.off(sidebar_watch)
local board_reads=reads.board
board.teams[1].name='blue';pulse();assert(reads.board==board_reads)
local late_boards=0
local late_board=listen('scoreboardChange',function()late_boards=late_boards+1 end)
pulse();assert(late_boards==0)
board.teams[1].name='green';pulse();assert(late_boards==1)

-- Registration during delivery does not deliver the current sample to the new listener.
local late,late_count=nil,0
local register=listen('tabPlayerAdded',function()
    if not late then late=listen('tabPlayerChanged',function()late_count=late_count+1 end)end
end)
pulse();roster[#roster+1]={uuid='d',name='Dee',ping=0};roster[1].ping=1
pulse();assert(late and late_count==0)
roster[1].ping=2;pulse();assert(late_count==0)
roster[1].ping=3;pulse();assert(late_count==1)
local victim
listen('tabPlayerRemoved',function()events.off(victim)end)
victim=listen('tabPlayerRemoved',function()error('disconnected listener received a pending event')end)
pulse();table.remove(roster,1);pulse();assert(not events.off(victim))
for _,handle in ipairs(handles)do events.off(handle)end
assert(pulse==nil and opened==closed)
print('Scoreboard, sidebar and tab-list event checks passed')
