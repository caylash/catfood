local native=__catfood_resources
__catfood_resources=nil
local kind,raise,next=type,error,next
local function call(name,...)
    local ok,a,b=pcall(native[name],...)
    if not ok then return nil,tostring(a) end
    return a,b
end
local function integer(value,low,high,label)
    if kind(value)~="number" or not(value>=low and value<=high) or value~=math.floor(value) then raise(label.." is out of range",3) end
    return value
end
local function text(value,identifier)
    if kind(value)~="string" or #value>1024 or value:find("[%z\1-\31\127]") then raise("invalid resource text",3) end
    if identifier then local colon=value:find(":",1,true);if not colon or colon==1 or colon==#value then raise("expected a namespaced resource identifier",3) end end
    return value
end
local kinds={items=true,blocks=true,sounds=true,effects=true,enchantments=true}
local function category(value)
    if kind(value)~="string" or not kinds[value] then raise("registry kind must be items, blocks, sounds, effects or enchantments",3) end
    return value
end
registry={}
function registry.get(group,id)
    local rows,why=call("query",category(group),text(id,true),0,0)
    if rows then return rows[1] end
    return nil,why
end
function registry.list(group,prefix,limit,offset)
    local rows,total=call("query",category(group),text(prefix==nil and "" or prefix,false),integer(limit==nil and 128 or limit,1,256,"registry limit"),integer(offset==nil and 0 or offset,0,65536,"registry offset"))
    if rows then json.array(rows) end
    return rows,total
end
sound={}
local handles=setmetatable({},{__mode="k"})
local active={}
local timer
local function idle()
    if not next(active) and timer then timer:disconnect();timer=nil end
end
local function token(handle)
    local id=handles[handle];if not id then raise("expected a sound handle from this run",3) end
    return id
end
local function pulse()
    local ids,why=call("sound",4,0,"",1,1)
    if not ids then raise(why,0) end
    local playing={};for _,id in ipairs(ids) do playing[id]=true end
    for handle,id in next,active do if not playing[id] then active[handle]=nil end end
    idle()
end
function sound.play(id,volume,pitch)
    text(id,true);volume=volume==nil and 1 or volume;pitch=pitch==nil and 1 or pitch
    if kind(volume)~="number" or not(volume>=0 and volume<=1) then raise("sound volume must be from 0 to 1",2) end
    if kind(pitch)~="number" or not(pitch>=.5 and pitch<=2) then raise("sound pitch must be from 0.5 to 2",2) end
    local id,why=call("sound",1,0,id,volume,pitch)
    if not id then return nil,why end
    if not timer then
        local ok,result=pcall(catfood.every,.1,pulse)
        if not ok then call("sound",2,id,"",1,1);return nil,tostring(result) end
        timer=result
    end
    local handle=setmetatable({},{__metatable="sound handle"})
    handles[handle]=id;active[handle]=id
    return handle
end
function sound.stop(handle)
    local id=token(handle)
    if not active[handle] then return false end
    local stopped,why=call("sound",2,id,"",1,1)
    if stopped~=nil then active[handle]=nil;idle() end
    return stopped,why
end
function sound.is_playing(handle)
    local id=token(handle)
    if not active[handle] then return false end
    local playing,why=call("sound",3,id,"",1,1)
    if playing==false then active[handle]=nil;idle() end
    return playing,why
end
local registry_module,sound_module,data_module,previous_require=registry,sound,data,require
function require(name)
    if name=="data" then return data_module end
    if name=="registry" then return registry_module end
    if name=="sound" then return sound_module end
    return previous_require(name)
end
