jit.off()
local bootstrap = assert(arg[1], "missing helpers path")
mc = {}
assert(loadfile(bootstrap))()
mc = nil
local codec = json
local function emit(event)
    io.write(codec.encode(event), "\n")
    io.flush()
end
local function display(value, limit)
    if type(value) ~= "string" then return tostring(value) end
    -- Keep arbitrary Lua byte strings safe for the JSON transport.
    limit = limit or 2048
    local original_length = #value
    value = value:sub(1,limit)
    local valid,invalid = utf8.valid(value)
    if not valid and original_length > #value and invalid >= #value-2 then
        value = value:sub(1,invalid-1)
        valid = true
    end
    local pattern = valid and "[%z\1-\8\11\12\14-\31\127]" or "[%z\1-\8\11\12\14-\31\127-\255]"
    return (value:gsub(pattern, function(c)
        return string.format("\\x%02x", c:byte())
    end))
end
local function inspect(value, nested)
    local kind = type(value)
    if kind == "string" then return display(string.format("%q", value:sub(1, 256))) end
    if kind == "number" or kind == "boolean" or kind == "nil" then return display(value) end
    if kind ~= "table" or nested then return "<"..kind..">" end
    local parts = {}
    for key, item in next, value do
        if #parts == 6 then parts[#parts+1] = "..."; break end
        parts[#parts+1] = inspect(key, true).." = "..inspect(item, true)
    end
    return "{"..table.concat(parts, ", ").."}"
end
local line = io.read("*l")
if not line then return end
local ok, request = pcall(codec.decode, line)
if not ok or type(request) ~= "table" or type(request.source) ~= "string" then
    emit({type="error", message="Invalid debug request"}); return
end
local env = {}
-- The string metatable uses the worker's original library as its method table.
string.dump = nil
for _, name in ipairs({"assert","error","ipairs","pairs","next","pcall","xpcall","select","tonumber","tostring","type","unpack","rawequal","rawget","rawset","_VERSION"}) do env[name] = _G[name] end
for _, name in ipairs({"math","string","table","bit","json","utf8","text","array","number","object","minecraft","color","stats","csv","duration","grid","fmt"}) do
    env[name] = {}
    for key, value in pairs(_G[name]) do env[name][key] = value end
end
env._G = env
local script_metatables = setmetatable({}, {__mode = "k"})
env.getmetatable = function(value)
    if type(value) == "table" and script_metatables[value] then return getmetatable(value) end
end
env.setmetatable = function(value, meta)
    if type(value) ~= "table" or value == codec.null or
        (getmetatable(value) ~= nil and not script_metatables[value]) then
        error("Protected metatable", 2)
    end
    setmetatable(value, meta)
    script_metatables[value] = meta ~= nil or nil
    return value
end
local captured = request.snapshot
local function copy(value) if value ~= nil then return codec.clone(value) end end
local function captured_item(slot)
    if type(slot) ~= "number" or slot ~= math.floor(slot) or slot < 0 or slot > 35 then error("Invalid slot (0-35)") end
    if captured then
        for _,item in ipairs(captured.inventory) do if item.slot == slot then return copy(item) end end
    end
end
env.snapshot = {
    available = function() return captured ~= nil end,
    data = function() return copy(captured) end,
    player = function() return captured and copy(captured.player) or nil end,
    position = function() return captured and copy(captured.player.position) or nil end,
    rotation = function() return captured and copy(captured.player.rotation) or nil end,
    experience = function() return captured and copy(captured.player.experience) or nil end,
    world = function() return captured and copy(captured.world) or nil end,
    inventory = function() return captured and copy(captured.inventory) or nil end,
    inventory_slot = captured_item,
    held_item = function() return captured and captured_item(captured.player.selected_slot) or nil end,
    world_time = function() return captured and captured.world.time or nil end,
    fps = function() return captured and captured.client.fps or nil end,
    captured_at = function() return captured and captured.captured_at or nil end
}
env.print = function(...)
    local parts = {}
    for i = 1, math.min(select("#", ...), 64) do
        local value = select(i, ...)
        parts[i] = type(value) == "string" and display(value) or inspect(value)
    end
    emit({type="output", message=display(table.concat(parts, "\t"),4096)})
end
local chunk, compile_error = load(request.source, "@editor.lua", "t", env)
if not chunk then emit({type="error", message=display(compile_error)}); return end
local breaks = {}
for _, value in ipairs(request.breakpoints or {}) do breaks[value] = true end
local mode, previous_depth = "step", 0
local heap_limit_kib = 32 * 1024
local heap_check_interval = 4096
local function check_heap()
    if collectgarbage("count") <= heap_limit_kib then return end
    collectgarbage("collect")
    if collectgarbage("count") > heap_limit_kib then
        emit({type="error", message="Lua heap limit exceeded (32 MiB)"})
        os.exit(1)
    end
end
local function hook(event, current)
    check_heap()
    if event ~= "line" then return end
    local info = debug.getinfo(2, "S")
    if info.source ~= "@editor.lua" then return end
    if mode == "continue" and not breaks[current] then return end
    local depth = 2
    while debug.getinfo(depth+1, "f") do depth = depth+1 end
    if not breaks[current] and mode ~= "step" and not (mode == "next" and depth <= previous_depth) then return end
    local locals = codec.array()
    for i = 1, 64 do
        local name, value = debug.getlocal(2, i)
        if not name then break end
        if name:sub(1, 1) ~= "(" then locals[#locals+1] = {name=name, value=inspect(value)} end
    end
    emit({type="paused", line=current, locals=locals})
    local command = io.read("*l")
    if command == "step" or command == "next" or command == "continue" then
        mode, previous_depth = command, depth
    else
        os.exit(0)
    end
end
debug.sethook(hook, "l", heap_check_interval)
local success, failure = xpcall(chunk, function(err) return debug.traceback(inspect(err), 2) end)
debug.sethook()
check_heap()
if success then emit({type="finished"}) else emit({type="error", message=display(failure)}) end
