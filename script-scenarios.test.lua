-- Runs the actual example chunks with a virtual clock and supplied game snapshots.
mc={};dofile('native/payload/bootstrap.lua')
local encode=json.encode
local function copy(value)
    if type(value)~="table" then return value end
    local result={};for key,item in pairs(value) do result[key]=copy(item) end;return result
end
local function scenario(file,config,state)
    state=state or {}
    local s={now=0,state=state,tasks={},connections={},attacks={},swings={},selections={},frames={},messages={},snapshots=0,nbt_reads=0,clears=0}
    local env={json=json}
    setmetatable(env,{__index=_G})
    env.print=function(...)
        local parts={};for i=1,select('#',...) do parts[i]=tostring(select(i,...)) end;s.messages[#s.messages+1]=table.concat(parts,'\t')
    end
    env.AUTOCLICKER_CONFIG=config;env.HOTBAR_GUARDIAN_CONFIG=config
    local function connection(kind,value,callback)
        local c={kind=kind,value=value,callback=callback,active=true,due=s.now+(kind=="timer" and value or 0)}
        c.disconnect=function() c.active=false end;s.connections[#s.connections+1]=c;return c
    end
    env.catfood={api_version=57,on_key=function(key,callback) return connection("key",key,callback) end,on_world_join=function(callback) return connection("join",nil,callback) end,on_world_leave=function(callback) return connection("leave",nil,callback) end,every=function(interval,callback) return connection("timer",interval,callback) end}
    env.task={spawn=function(callback)
        local job=coroutine.create(callback);s.tasks[#s.tasks+1]={job=job,due=s.now,wait_started=s.now,active=true};return job
    end,wait=function(seconds) return coroutine.yield(seconds) end,cancel=function(job) for _,t in ipairs(s.tasks) do if t.job==job then t.active=false end end end}
    local function held()
        for _,item in ipairs(state.inventory or {}) do if item.slot==(state.selected or 0) then return item end end
    end
    env.mc={world=function() if state.world~=false then return {} end end,in_world=function() return state.world~=false end,window_focused=function() return state.focus~=false end,game_focused=function() return state.game_focus~=false end,screen_open=function() return state.screen==true end,alive=function() return state.alive~=false end,mouse_down=function() return state.mouse~=false end,
        attack_entity=function()
            if state.attack_error then error(type(state.attack_error)=='string' and state.attack_error or 'test attack error') end
            if state.always_stale or (state.attack_rejections or 0)>0 then state.attack_rejections=math.max(0,(state.attack_rejections or 0)-1);error('Minecraft crosshair target changed before the interaction ran') end
            s.attacks[#s.attacks+1]=s.now;return state.entity~=false
        end,
        swing_hand=function() if state.swing_error then error('test swing error') end;s.swings[#s.swings+1]=s.now end,
        clear_draw=function() s.clears=s.clears+1;s.frame=nil end,draw=function(frame) s.frame=copy(frame);s.frames[#s.frames+1]=copy(frame) end,
        inventory_snapshot=function()
            if state.snapshot_error then error('test snapshot error') end
            s.snapshots=s.snapshots+1;if state.on_snapshot then state.on_snapshot(s.snapshots,state) end
            return {selected_slot=state.selected or 0,inventory=copy(state.inventory or {}),armor={},held_item=copy(held()),cursor_item=copy(state.cursor)}
        end,
        item_nbt=function(source,slot)
            assert(source=="inventory");s.nbt_reads=s.nbt_reads+1
            if state.nbt_error then error('test NBT error') end
            return copy((state.nbt or {})[slot])
        end,
        select_slot=function(slot) if state.select_error then error('test select error') end;s.selections[#s.selections+1]=slot;state.selected=slot end}
    function s.emit(kind,value)
        for _,c in ipairs(s.connections) do if c.active and c.kind==kind and c.value==value then c.callback() end end
    end
    function s.advance(seconds)
        local deadline=s.now+seconds
        for iteration=1,100000 do
            local due=math.huge
            for _,c in ipairs(s.connections) do if c.active and c.kind=="timer" then due=math.min(due,c.due) end end
            for _,t in ipairs(s.tasks) do if t.active then due=math.min(due,t.due) end end
            if due>deadline then s.now=deadline;return end
            s.now=math.max(s.now,due)
            for _,c in ipairs(s.connections) do if c.active and c.kind=="timer" and c.due<=s.now then c.callback();c.due=s.now+c.value end end
            for _,t in ipairs(s.tasks) do
                if t.active and t.due<=s.now then
                    local ok,wait=coroutine.resume(t.job,s.now-t.wait_started);assert(ok,wait)
                    if coroutine.status(t.job)=="dead" then t.active=false
                    else assert(type(wait)=="number" and wait>0);t.wait_started=s.now;t.due=s.now+wait end
                end
            end
        end
        error('Virtual scheduler did not settle')
    end
    function s.resources()
        local count=0;for _,c in ipairs(s.connections) do if c.active then count=count+1 end end
        for _,t in ipairs(s.tasks) do if t.active then count=count+1 end end;return count
    end
    function s.stopped()
        s.emit('key','F9');s.advance(0);assert(s.resources()==0,'Stopped script retained callbacks/tasks')
    end
    local chunk=assert(loadfile(file));setfenv(chunk,env);chunk();return s
end
local click='examples/autoclicker.lua'
local guardian='examples/hotbar-guardian.lua'
local checked=0
local function check(callback) callback();checked=checked+1 end
math.randomseed(5187)
check(function()
    local s=scenario(click,{cps=10});s.advance(1);assert(#s.attacks>=9 and #s.attacks<=12 and #s.swings==0)
    local count=#s.attacks;s.emit('key','F6');s.advance(.5);assert(#s.attacks==count)
    s.emit('key','F6');s.advance(.2);assert(#s.attacks>count)
    s.stopped();count=#s.attacks;s.advance(10);assert(#s.attacks==count)
end)
for _,guard in ipairs({'world','focus','game_focus','screen','alive','mouse'}) do check(function()
    local state={[guard]=guard=='screen'};local s=scenario(click,nil,state);s.advance(.6);assert(#s.attacks==0 and #s.swings==0)
    state[guard]=guard~='screen';if guard=='world' then s.emit('join') end;s.advance(.3);assert(#s.attacks>0)
    state[guard]=guard=='screen';local count=#s.attacks;s.advance(.5);assert(#s.attacks==count);s.stopped()
end) end
check(function()
    local s=scenario(click,{cps=10,mode='butterfly',double_click_rate=100});s.advance(.85)
    assert(#s.attacks>=16 and #s.attacks<=20)
    for i=1,#s.attacks-1 do local gap=s.attacks[i+1]-s.attacks[i];if i%2==1 then assert(gap>=.0179 and gap<=.0261) else assert(gap>.06 and gap<.09) end end
    s.emit('key','F7');s.advance(.3);s.stopped()
end)
check(function()
    local s=scenario(click,{cps=10});s.now=2;s.advance(0);assert(#s.attacks==1,'Late scheduling caused a catch-up burst');s.stopped()
end)
for _,flag in ipairs({'attack_error','swing_error'}) do check(function()
    local s=scenario(click,nil,{[flag]=true,entity=false});s.advance(.3);assert(s.resources()==0)
end) end
check(function() local s=scenario(click,nil,{entity=false});s.advance(.3);assert(#s.attacks>0 and #s.swings==#s.attacks);s.stopped() end)
check(function() local s=scenario(click,{swing_empty=false},{entity=false});s.advance(.3);assert(#s.attacks>0 and #s.swings==0);s.stopped() end)
check(function() local s=scenario(click,{require_hold=false},{mouse=false});s.advance(.3);assert(#s.attacks>0);s.emit('leave');s.advance(0);assert(s.resources()==0) end)
check(function() local s=scenario(click,nil,{attack_rejections=3});s.advance(.5);assert(#s.attacks>0 and #s.swings==0 and s.resources()>0);s.stopped();assert(s.messages[#s.messages]:find('stale requests\t3',1,true)) end)
check(function() local s=scenario(click,nil,{always_stale=true});s.advance(1);assert(#s.attacks==0 and #s.swings==0 and #s.messages==2 and s.resources()>0);s.stopped() end)
check(function() local s=scenario(click,nil,{attack_error='Minecraft unrelated state changed'});s.advance(.1);assert(s.resources()==0) end)
for _,config in ipairs({false,{cps=0},{cps=21},{cps=0/0},{mode='bad'},{double_click_rate=101},{require_hold=1},{swing_empty=1}}) do check(function() assert(not pcall(scenario,click,config)) end) end
local function tool(slot,durability,registry)
    return {slot=slot,id=5,registry_name=registry or 'test:tool',count=1,name='Tool',damageable=true,max_damage=100,damage=100-durability,durability=durability}
end
local function tag(value) return {type='compound',value={ench={type='string',value=value}}} end
check(function()
    local state={inventory={tool(0,3),tool(1,90),tool(2,70),tool(9,99)},nbt={[0]=tag('same'),[1]=tag('other'),[2]=tag('same')}}
    local s=scenario(guardian,nil,state);s.advance(.26);assert(#s.selections==1 and s.selections[1]==2)
    s.advance(1);assert(#s.selections==1,'Healthy replacement oscillated');s.stopped()
end)
check(function()
    local s=scenario(guardian,nil,{inventory={tool(0,3),tool(1,80),tool(2,80)}});s.advance(.26);assert(s.selections[1]==1);s.stopped()
end)
for _,guard in ipairs({'world','focus','game_focus','screen','alive'}) do check(function()
    local state={inventory={tool(0,3),tool(1,80)},[guard]=guard=='screen'};local s=scenario(guardian,nil,state)
    s.advance(1);assert(#s.selections==0 and s.snapshots==0 and s.nbt_reads==0);s.stopped()
end) end
for _,kind in ipairs({'healthy','wrong-registry','different-nbt','cursor','empty','no-hotbar','not-damageable'}) do check(function()
    local state={inventory={tool(0,3),tool(1,80)}}
    if kind=='healthy' then state.inventory[1]=tool(0,20)
    elseif kind=='wrong-registry' then state.inventory[2]=tool(1,80,'other:tool')
    elseif kind=='different-nbt' then state.nbt={[0]=tag('one'),[1]=tag('two')}
    elseif kind=='cursor' then state.cursor={count=1}
    elseif kind=='empty' then state.inventory={}
    elseif kind=='no-hotbar' then state.inventory[2]=tool(9,80)
    elseif kind=='not-damageable' then state.inventory[1].damageable=false end
    local s=scenario(guardian,nil,state);s.advance(1);assert(#s.selections==0);assert(#s.messages<=2,'Idle warning spammed');s.stopped()
end) end
for _,change in ipairs({'selected','held','candidate'}) do check(function()
    local state={inventory={tool(0,3),tool(1,80)}}
    state.on_snapshot=function(count,current)
        if count~=2 then return end
        if change=='selected' then current.selected=1
        elseif change=='held' then current.inventory[1]=tool(0,2)
        else current.inventory[2]=tool(1,60) end
    end
    local s=scenario(guardian,nil,state);s.advance(.26);assert(#s.selections==0,'Changed inventory was acted on');s.stopped()
end) end
for _,flag in ipairs({'snapshot_error','nbt_error','select_error'}) do check(function()
    local s=scenario(guardian,nil,{inventory={tool(0,3),tool(1,80)},[flag]=true});s.advance(.3);assert(s.resources()==0 and #s.selections==0)
end) end
check(function()
    local s=scenario(guardian,nil,{inventory={tool(0,3),tool(1,80)}});s.emit('key','F6');s.advance(.3);assert(#s.selections==0)
    s.emit('key','F6');s.advance(.3);assert(#s.selections==1);s.emit('leave');assert(s.resources()==0)
end)
for _,config in ipairs({false,{remaining=-1},{remaining=0/0},{remaining=1.5},{remaining=10001}}) do check(function() assert(not pcall(scenario,guardian,config)) end) end
print(checked..' real-script scenarios passed: timing, gates, cleanup, NBT matching, replacement ordering, races and failure handling')
