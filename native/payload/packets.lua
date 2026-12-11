local native=__catfood_packets
__catfood_packets=nil
local kind,raise,next=type,error,next
local wait,protected=task.wait,pcall
local timer,mode
local watchers,rules={},{}
local epoch=0
local function call(name,...)
    local ok,a,b,c=protected(native[name],...)
    if not ok then return nil,tostring(a) end
    return a,b,c
end
local function integer(value,low,high,label)
    if kind(value)~="number" or not(value>=low and value<=high) or value~=math.floor(value) then raise(label.." is out of range",3) end
    return value
end
local function options(value,filter)
    if value==nil then value={} end
    if kind(value)~="table" then raise("packet options must be a table",3) end
    local allowed=filter and {direction=true,id=true,class_name=true} or {direction=true,ids=true,payload=true}
    for key in next,value do if not allowed[key] then raise("unknown packet option",3) end end
    local direction=rawget(value,"direction")
    if direction==nil then direction="both" end
    local mask=({incoming=1,outgoing=2,both=3})[direction]
    if not mask then raise("packet direction must be incoming, outgoing or both",3) end
    if filter then
        local id,name=rawget(value,"id"),rawget(value,"class_name")
        if id~=nil then integer(id,0,2147483647,"packet ID") end
        if name~=nil and (kind(name)~="string" or #name==0 or #name>4096 or name:find("%z")) then raise("invalid packet class name",3) end
        return {mask=mask,id=id,class_name=name}
    end
    local payload=rawget(value,"payload")
    if payload~=nil and kind(payload)~="boolean" then raise("packet payload option must be a boolean",3) end
    local selected,ids=rawget(value,"ids")
    if selected~=nil then
        if kind(selected)~="table" or #selected>256 then raise("packet IDs must be a dense array of at most 256 IDs",3) end
        local count=0;ids={}
        for key,id in next,selected do
            integer(key,1,#selected,"packet ID array index");integer(id,0,2147483647,"packet ID");ids[id]=true;count=count+1
        end
        if count~=#selected then raise("packet IDs must be a dense array",3) end
    end
    return {mask=mask,ids=ids,payload=payload==true}
end
local function selected(record,event)
    return (record.mask==3 or record.mask==(event.direction=="incoming" and 1 or 2)) and (record.ids==nil or record.ids[event.id])
end
local function aggregate()
    local incoming,outgoing,payload,all=false,false,false,false
    local ids={}
    for record in next,watchers do
        incoming=incoming or record.mask==1 or record.mask==3
        outgoing=outgoing or record.mask>=2
        payload=payload or record.payload
        if record.ids==nil then all=true else for id in next,record.ids do ids[id]=true end end
    end
    local list;if not all then list={};for id in next,ids do list[#list+1]=id end end
    return call("configure",(incoming and 1 or 0)+(outgoing and 2 or 0),list,payload)
end
local function stop_timer_if_idle()
    if not next(watchers) and not next(rules) and timer then timer:disconnect();timer=nil end
end
local function pulse()
    local status,problem=call("status");if not status then raise(problem,0) end
    if mode~="callbacks" then return end
    local events,why=call("drain",16);if not events then raise(why,0) end
    local current={};for record in next,watchers do current[#current+1]=record end
    for _,event in ipairs(events) do
        for _,record in ipairs(current) do if watchers[record] and selected(record,event) then
            local copy={};for key,value in next,event do if key~="data" or record.payload then copy[key]=value end end
            if not record.payload then copy.truncated=false end
            record.callback(copy)
        end end
    end
end
local function keep_alive()
    if timer then return true end
    local ok,result=protected(catfood.every,.05,pulse)
    if not ok then return nil,tostring(result) end
    timer=result;return true
end
local function watch(callback,value)
    local requested=callback and "callbacks" or "manual"
    if mode and mode~=requested then raise("manual packet capture and callbacks cannot be mixed in one run",3) end
    local count=0;for _ in next,watchers do count=count+1 end
    if count>=32 or requested=="manual" and count>0 then raise("packet capture limit reached",3) end
    local record=options(value,false);record.callback=callback;watchers[record]=true
    local ok,problem=aggregate()
    if not ok then watchers[record]=nil;return nil,problem end
    mode=requested
    local alive,why=keep_alive()
    if not alive then watchers[record]=nil;aggregate();if not next(watchers) then mode=nil end;return nil,why end
    return {disconnect=function()
        if not watchers[record] then return false end
        watchers[record]=nil
        local result,why=aggregate()
        if not next(watchers) then mode=nil end
        stop_timer_if_idle()
        if not result then return nil,why end
        return true
    end}
end
packets={}
function packets.capture(value) return watch(nil,value) end
function packets.on(callback,value)
    if kind(callback)~="function" then raise("packet callback must be a function",2) end
    return watch(callback,value)
end
function packets.poll(maximum)
    if mode~="manual" then raise("packets.poll requires an active manual capture",2) end
    maximum=integer(maximum==nil and 64 or maximum,1,64,"packet poll limit")
    local result,problem=call("drain",maximum)
    if result then json.array(result) end
    return result,problem
end
function packets.filter(value)
    local record=options(value,true)
    local id,problem=call("rule",record.mask,record.id,record.class_name)
    if not id then return nil,problem end
    rules[record]=id
    local alive,why=keep_alive()
    if not alive then rules[record]=nil;call("unrule",id);return nil,why end
    return {disconnect=function()
        if not rules[record] then return false end
        local result,why=call("unrule",rules[record])
        if result==nil then return nil,why end
        rules[record]=nil;stop_timer_if_idle();return result
    end}
end
function packets.status() return call("status") end
function packets.send(id,data,timeout)
    integer(id,0,2147483647,"packet ID")
    if kind(data)~="string" or #data>65536 then raise("packet payload must be a binary string of at most 64 KiB",2) end
    timeout=timeout==nil and 2 or timeout
    if kind(timeout)~="number" or not(timeout>=.01 and timeout<=5) then raise("packet timeout must be from 0.01 to 5 seconds",2) end
    local job,problem=call("submit",id,data,timeout)
    if not job then return nil,problem end
    local started=epoch
    while started==epoch do
        local done,success,why=call("poll",job)
        if done==nil then return nil,success end
        if done then if success then return true end;return nil,why end
        wait(.01)
    end
    return nil,"packet API closed"
end
function packets.close()
    epoch=epoch+1
    watchers,rules,mode={},{},nil
    if timer then timer:disconnect();timer=nil end
    call("close")
end
local packet_module,previous_require=packets,require
function require(name) if name=="packets" then return packet_module end;return previous_require(name) end
