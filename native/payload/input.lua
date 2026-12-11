local native=__catfood_input
__catfood_input=nil
local kind,raise=type,error
local timer
local function call(action,...)
    local ok,a=pcall(native,action,...)
    if not ok then return nil,tostring(a) end
    return a
end
local function idle(count)
    if count==0 and timer then timer:disconnect();timer=nil end
end
local function pulse()
    local count,why=call(4,0,false)
    if count==nil then raise(why,0) end
    idle(count)
end
local function ensure_timer()
    if timer then return true end
    local ok,result=pcall(catfood.every,.1,pulse)
    if not ok then call(6,0,false);return nil,tostring(result) end
    timer=result;return true
end
local function set(value,down,mouse)
    if kind(down)~="boolean" then raise("input held state must be a boolean",3) end
    local result,why=call(mouse and 2 or 1,value,down)
    if result==nil then return nil,why end
    if down and result then local ok,problem=ensure_timer();if not ok then return nil,problem end end
    if not down then local count,problem=call(4,0,false);if count==nil then return nil,problem end;idle(count) end
    return result
end
input={}
function input.key(key,down) return set(key,down,false) end
function input.mouse(button,down) return set(button,down,true) end
function input.cursor() return call(0,0,false) end
function input.release()
    local count,why=call(6,0,false)
    if count~=nil then idle(0) end
    return count,why
end
local input_module,previous_require=input,require
function require(name) if name=="input" then return input_module end;return previous_require(name) end
