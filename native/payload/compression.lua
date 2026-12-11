local native=__catfood_compression
__catfood_compression=nil
local function call(fn,...)
    local ok,value,problem=pcall(fn,...)
    if not ok then return nil,tostring(value)end
    return value,problem
end
compression={}
function compression.compress(value,algorithm)return call(native.compress,value,algorithm)end
function compression.decompress(value,algorithm)return call(native.decompress,value,algorithm)end
local module,previous_require=compression,require
function require(name)if name=='compression'then return module end;return previous_require(name)end
