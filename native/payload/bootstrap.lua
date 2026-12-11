-- Small data helpers bundled with Catfood; no filesystem or network access.
local type, pairs, rawget, tostring, tonumber, error, select, unpack = type, pairs, rawget, tostring, tonumber, error, select, unpack
local concat, sort, char, byte, sub, format = table.concat, table.sort, string.char, string.byte, string.sub, string.format
local floor, huge = math.floor, math.huge
local array_mt, null = {}, {}
json = { null = null }

local function fail(message) error(message, 3) end
local function text_arg(value)
    if type(value) ~= "string" then fail("expected a string") end
    return value
end
text = {}
function text.trim(value)
    return (text_arg(value):gsub("^%s+", ""):gsub("%s+$", ""))
end
function text.starts_with(value, prefix)
    value, prefix = text_arg(value), text_arg(prefix)
    return sub(value, 1, #prefix) == prefix
end
function text.ends_with(value, suffix)
    value, suffix = text_arg(value), text_arg(suffix)
    return #suffix == 0 or sub(value, -#suffix) == suffix
end
function text.remove_prefix(value,prefix)
    if text.starts_with(value,prefix) then return sub(value,#prefix+1) end
    return value
end
function text.remove_suffix(value,suffix)
    if text.ends_with(value,suffix) then return sub(value,1,#value-#suffix) end
    return value
end
function text.split(value, separator)
    value, separator = text_arg(value), text_arg(separator)
    if separator == "" then fail("separator must not be empty") end
    local parts, position = {}, 1
    while true do
        local first, last = string.find(value, separator, position, true)
        if not first then
            parts[#parts+1] = sub(value, position)
            return parts
        end
        parts[#parts+1] = sub(value, position, first-1)
        position = last+1
    end
end
function text.contains(value, needle)
    value,needle = text_arg(value),text_arg(needle)
    return value:find(needle,1,true) ~= nil
end
function text.replace(value, needle, replacement)
    return concat(text.split(value,needle),text_arg(replacement))
end
function text.count(value, needle)
    value,needle = text_arg(value),text_arg(needle)
    if needle == "" then fail("needle must not be empty") end
    local count,position = 0,1
    while true do
        local first,last = value:find(needle,position,true)
        if not first then return count end
        count,position = count+1,last+1
    end
end
function text.lines(value)
    return text.split((text_arg(value):gsub("\r\n","\n"):gsub("\r","\n")),"\n")
end
function text.is_blank(value)
    return text_arg(value):find("%S") == nil
end
function text.indent(value,prefix)
    prefix = text_arg(prefix == nil and "    " or prefix)
    if prefix:find("[\r\n]") then fail("indent prefix must not contain newlines") end
    local lines = text.lines(value)
    for i = 1,#lines do if lines[i] ~= "" then lines[i] = prefix..lines[i] end end
    return concat(lines,"\n")
end
function text.dedent(value)
    local lines = text.lines(value)
    local minimum
    for _,line in ipairs(lines) do
        if not text.is_blank(line) then
            local width = #line:match("^[ \t]*")
            minimum = minimum == nil and width or math.min(minimum,width)
        end
    end
    minimum = minimum or 0
    for i,line in ipairs(lines) do lines[i] = text.is_blank(line) and "" or sub(line,minimum+1) end
    return concat(lines,"\n")
end

local function dense_length(values)
    if type(values) ~= "table" then fail("expected an array") end
    local length, count = #values, 0
    for key in pairs(values) do
        if type(key) ~= "number" or key < 1 or key > length or key ~= floor(key) then
            fail("expected a dense array")
        end
        count = count+1
    end
    if count ~= length then fail("expected a dense array") end
    return length
end
local function array_length(values, callback)
    if type(callback) ~= "function" then fail("expected a callback") end
    return dense_length(values)
end
array = {}
function array.map(values, callback)
    local result = {}
    for i = 1, array_length(values, callback) do
        local value = callback(rawget(values, i), i)
        if value == nil then fail("map callback must not return nil") end
        result[i] = value
    end
    return result
end
function array.filter(values, callback)
    local result = {}
    for i = 1, array_length(values, callback) do
        local value = rawget(values, i)
        if callback(value, i) then result[#result+1] = value end
    end
    return result
end
function array.reduce(values, callback, initial)
    local result = initial
    for i = 1, array_length(values, callback) do
        result = callback(result, rawget(values, i), i)
    end
    return result
end
function array.find(values, callback)
    for i = 1, array_length(values,callback) do
        local value = rawget(values,i)
        if callback(value,i) then return value,i end
    end
    return nil,nil
end
function array.index_of(values, target)
    for i = 1, dense_length(values) do
        if rawequal(rawget(values,i),target) then return i end
    end
    return nil
end
function array.reverse(values)
    local result = {}
    for i = dense_length(values),1,-1 do result[#result+1] = rawget(values,i) end
    return result
end
function array.unique(values)
    local result,seen = {},{}
    for i = 1, dense_length(values) do
        local value = rawget(values,i)
        if type(value) == "number" and value ~= value then
            result[#result+1] = value
        elseif not seen[value] then
            seen[value] = true
            result[#result+1] = value
        end
    end
    return result
end
function array.concat(left, right)
    local result = {}
    for i = 1, dense_length(left) do result[i] = rawget(left,i) end
    for i = 1, dense_length(right) do result[#result+1] = rawget(right,i) end
    return result
end
function array.sorted(values, compare)
    if compare ~= nil and type(compare) ~= "function" then fail("expected a comparator") end
    local result = {}
    for i = 1, dense_length(values) do result[i] = rawget(values,i) end
    sort(result,compare)
    return result
end
function array.partition(values,callback)
    local yes,no = {},{}
    for i = 1,array_length(values,callback) do
        local value = rawget(values,i)
        local result = callback(value,i) and yes or no
        result[#result+1] = value
    end
    return yes,no
end
function array.group_by(values,callback)
    local groups = {}
    for i = 1,array_length(values,callback) do
        local value = rawget(values,i)
        local key = text_arg(callback(value,i))
        local group = groups[key]
        if not group then group = setmetatable({},array_mt); groups[key] = group end
        group[#group+1] = value
    end
    return groups
end
function array.zip(left,right)
    local count = dense_length(left)
    if dense_length(right) ~= count then fail("zip requires arrays of equal length") end
    local result = {}
    for i = 1,count do result[i] = {rawget(left,i),rawget(right,i)} end
    return result
end
function array.flatten(values)
    local result = {}
    for i = 1,dense_length(values) do
        local nested = rawget(values,i)
        for j = 1,dense_length(nested) do result[#result+1] = rawget(nested,j) end
    end
    return result
end
function array.flat_map(values,callback)
    local result = {}
    for i = 1,array_length(values,callback) do
        local group = callback(rawget(values,i),i)
        for j = 1,dense_length(group) do result[#result+1] = rawget(group,j) end
    end
    return result
end
function array.enumerate(values)
    local result = {}
    for i = 1,dense_length(values) do result[i] = {index=i,value=rawget(values,i)} end
    return result
end
function array.any(values,callback)
    for i = 1,array_length(values,callback) do if callback(rawget(values,i),i) then return true end end
    return false
end
function array.all(values,callback)
    for i = 1,array_length(values,callback) do if not callback(rawget(values,i),i) then return false end end
    return true
end
local function array_set(values)
    local seen = {}
    for i = 1,dense_length(values) do
        local value = rawget(values,i)
        if type(value) ~= "number" or value == value then seen[value] = true end
    end
    return seen
end
local function set_contains(seen,value)
    return (type(value) ~= "number" or value == value) and seen[value] == true
end
function array.union(left,right)
    return array.unique(array.concat(left,right))
end
function array.intersection(left,right)
    local seen = array_set(right)
    return array.unique(array.filter(left,function(value) return set_contains(seen,value) end))
end
function array.difference(left,right)
    local seen = array_set(right)
    return array.unique(array.filter(left,function(value) return not set_contains(seen,value) end))
end
function array.symmetric_difference(left,right)
    return array.concat(array.difference(left,right),array.difference(right,left))
end
function array.contains(values,target)
    return array.index_of(values,target) ~= nil
end

object = {}
function object.keys(value)
    if type(value) ~= "table" or value == null or getmetatable(value) == array_mt then fail("expected an object") end
    local keys = {}
    for key in pairs(value) do
        if type(key) ~= "string" then fail("expected string object keys") end
        keys[#keys+1] = key
    end
    sort(keys)
    return setmetatable(keys, array_mt)
end
function object.values(value)
    local result = {}
    for i, key in ipairs(object.keys(value)) do result[i] = rawget(value, key) end
    return setmetatable(result, array_mt)
end
function object.entries(value)
    local result = {}
    for i, key in ipairs(object.keys(value)) do result[i] = {key=key, value=rawget(value, key)} end
    return setmetatable(result, array_mt)
end
function object.merge(left, right)
    local result = {}
    for _, key in ipairs(object.keys(left)) do result[key] = rawget(left, key) end
    for _, key in ipairs(object.keys(right)) do result[key] = rawget(right, key) end
    return result
end
local function requested_keys(keys)
    local selected = {}
    for i = 1, dense_length(keys) do selected[text_arg(rawget(keys,i))] = true end
    return selected
end
function object.pick(value, keys)
    local result,selected = {},requested_keys(keys)
    for _, key in ipairs(object.keys(value)) do
        if selected[key] then result[key] = rawget(value,key) end
    end
    return result
end
function object.omit(value, keys)
    local result,selected = {},requested_keys(keys)
    for _, key in ipairs(object.keys(value)) do
        if not selected[key] then result[key] = rawget(value,key) end
    end
    return result
end
function object.map_values(value, callback)
    if type(callback) ~= "function" then fail("expected a callback") end
    local result = {}
    for _, key in ipairs(object.keys(value)) do
        local mapped = callback(rawget(value,key),key)
        if mapped == nil then fail("map callback must not return nil") end
        result[key] = mapped
    end
    return result
end
function object.filter(value, callback)
    if type(callback) ~= "function" then fail("expected a callback") end
    local result = {}
    for _, key in ipairs(object.keys(value)) do
        local item = rawget(value,key)
        if callback(item,key) then result[key] = item end
    end
    return result
end
function object.count(value)
    return #object.keys(value)
end
function object.has(value,key)
    object.keys(value)
    return rawget(value,text_arg(key)) ~= nil
end
function object.get(value,key,default)
    object.keys(value)
    local found = rawget(value,text_arg(key))
    if found == nil then return default end
    return found
end
function object.rename_keys(value,mapping)
    for _,key in ipairs(object.keys(mapping)) do text_arg(rawget(mapping,key)) end
    local result = {}
    for _,key in ipairs(object.keys(value)) do
        local name = rawget(mapping,key) or key
        if rawget(result,name) ~= nil then fail("renamed object keys collide") end
        result[name] = rawget(value,key)
    end
    return result
end
function object.invert(value)
    local result = {}
    for _,key in ipairs(object.keys(value)) do
        local name = text_arg(rawget(value,key))
        if rawget(result,name) ~= nil then fail("object values must be unique to invert") end
        result[name] = key
    end
    return result
end

local function is_finite(value)
    return type(value) == "number" and value == value and value ~= huge and value ~= -huge
end
local function finite(value)
    if not is_finite(value) then
        fail("expected a finite number")
    end
    return value
end
number = {}
number.is_finite = is_finite
function number.is_integer(value)
    return is_finite(value) and math.abs(value) <= 9007199254740991 and value == floor(value)
end
function number.clamp(value, minimum, maximum)
    value, minimum, maximum = finite(value), finite(minimum), finite(maximum)
    if minimum > maximum then fail("minimum exceeds maximum") end
    return math.max(minimum, math.min(maximum, value))
end
function number.round(value, decimals)
    value = finite(value)
    decimals = decimals == nil and 0 or finite(decimals)
    if decimals < 0 or decimals > 15 or decimals ~= floor(decimals) then fail("decimals must be an integer from 0 to 15") end
    local scale = 10^decimals
    if math.abs(value) >= 2^52/scale then return value end
    local whole, fraction = math.modf(math.abs(value)*scale)
    return (value < 0 and -1 or 1)*(whole+(fraction >= 0.5 and 1 or 0))/scale
end
function number.lerp(start, finish, alpha)
    start, finish, alpha = finite(start), finite(finish), finite(alpha)
    if start == finish then return start end
    return finite(start*(1-alpha)+finish*alpha)
end
function number.sign(value)
    value = finite(value)
    return value > 0 and 1 or value < 0 and -1 or 0
end
function number.remap(value, in_min, in_max, out_min, out_max)
    value, in_min, in_max = finite(value), finite(in_min), finite(in_max)
    if in_min == in_max then fail("input range must not be empty") end
    local offset, span = value-in_min, in_max-in_min
    if math.abs(offset) == huge or math.abs(span) == huge then
        offset, span = value/2-in_min/2, in_max/2-in_min/2
    end
    return number.lerp(out_min, out_max, offset/span)
end
function number.wrap(value, minimum, maximum)
    value,minimum,maximum = finite(value),finite(minimum),finite(maximum)
    if minimum >= maximum then fail("wrap minimum must be below maximum") end
    if value >= minimum and value < maximum then return value end
    local span = finite(maximum-minimum)
    local offset = math.fmod(finite(value-minimum),span)
    if offset < 0 then offset = offset+span end
    local result = minimum+offset
    return result >= maximum and minimum or result
end
function number.snap(value, step, origin)
    value,step,origin = finite(value),finite(step),finite(origin == nil and 0 or origin)
    if step <= 0 then fail("snap step must be positive") end
    return finite(origin+number.round(finite((value-origin)/step))*step)
end
function number.approx_equal(a,b,tolerance)
    a,b,tolerance = finite(a),finite(b),finite(tolerance == nil and 1e-9 or tolerance)
    if tolerance < 0 then fail("tolerance must be nonnegative") end
    return math.abs(a-b) <= tolerance
end
function number.smoothstep(minimum,maximum,value)
    minimum,maximum,value = finite(minimum),finite(maximum),finite(value)
    if minimum >= maximum then fail("smoothstep minimum must be below maximum") end
    if value <= minimum then return 0 end
    if value >= maximum then return 1 end
    local t = number.remap(value,minimum,maximum,0,1)
    return t*t*(3-2*t)
end

local function compensated_add(sum,correction,value)
    local next_sum = finite(sum+value)
    -- Neumaier compensation keeps small values when much larger values cancel.
    if math.abs(sum) >= math.abs(value) then correction = finite(correction+((sum-next_sum)+value))
    else correction = finite(correction+((value-next_sum)+sum)) end
    return next_sum,correction
end
stats = {}
function stats.summary(values)
    local count, sum, correction, minimum, maximum = dense_length(values), 0, 0, nil, nil
    for i = 1, count do
        local value = finite(rawget(values,i))
        sum,correction = compensated_add(sum,correction,value)
        minimum = minimum == nil and value or math.min(minimum,value)
        maximum = maximum == nil and value or math.max(maximum,value)
    end
    sum = finite(sum+correction)
    return {count=count,sum=sum,min=minimum,max=maximum,mean=count > 0 and sum/count or nil}
end
function stats.sum(values) return stats.summary(values).sum end
function stats.mean(values) return stats.summary(values).mean end
function stats.percentile(values, percent)
    percent = finite(percent)
    if percent < 0 or percent > 100 then fail("percentile must be between 0 and 100") end
    local count, ordered = dense_length(values), {}
    if count == 0 then return nil end
    for i = 1, count do ordered[i] = finite(rawget(values,i)) end
    sort(ordered)
    local index = (count-1)*percent/100+1
    local lower = floor(index)
    return number.lerp(ordered[lower],ordered[math.min(lower+1,count)],index-lower)
end
function stats.median(values) return stats.percentile(values,50) end
function stats.variance(values)
    local summary = stats.summary(values)
    if summary.count == 0 then return nil end
    local sum = 0
    for i = 1, summary.count do
        local delta = rawget(values,i)-summary.mean
        sum = finite(sum+delta*delta)
    end
    return sum/summary.count
end
function stats.stddev(values)
    local variance = stats.variance(values)
    return variance ~= nil and math.sqrt(variance) or nil
end
function stats.cumulative_sum(values)
    local result,sum,correction = setmetatable({},array_mt),0,0
    for i = 1,dense_length(values) do
        sum,correction = compensated_add(sum,correction,finite(rawget(values,i)))
        result[i] = finite(sum+correction)
    end
    return result
end
function stats.moving_average(values,window)
    window = finite(window)
    if window < 1 or window ~= floor(window) then fail("window must be a positive integer") end
    local result,sum,correction = setmetatable({},array_mt),0,0
    for i = 1,dense_length(values) do
        if i > window then sum,correction = compensated_add(sum,correction,-rawget(values,i-window)) end
        sum,correction = compensated_add(sum,correction,finite(rawget(values,i)))
        if i >= window then result[#result+1] = finite(sum+correction)/window end
    end
    return result
end
function stats.histogram(values,width,origin)
    width,origin = finite(width),finite(origin == nil and 0 or origin)
    if width <= 0 then fail("histogram width must be positive") end
    local counts,indices,result = {},{},setmetatable({},array_mt)
    for i = 1,dense_length(values) do
        local index = floor(finite((finite(rawget(values,i))-origin)/width))
        if math.abs(index) > 9007199254740991 then fail("histogram bin index exceeds exact integer range") end
        if not counts[index] then indices[#indices+1] = index; counts[index] = 0 end
        counts[index] = counts[index]+1
    end
    sort(indices)
    for i,index in ipairs(indices) do
        local lower = finite(origin+index*width)
        local upper = finite(lower+width)
        if upper <= lower then fail("histogram interval is below floating-point resolution") end
        result[i] = {min=lower,max=upper,count=counts[index]}
    end
    return result
end
function stats.weighted_mean(values,weights)
    local count = dense_length(values)
    if dense_length(weights) ~= count then fail("values and weights must have equal lengths") end
    local total,total_c,weighted,weighted_c = 0,0,0,0
    for i = 1,count do
        local value,weight = finite(rawget(values,i)),finite(rawget(weights,i))
        if weight < 0 then fail("weights must be nonnegative") end
        total,total_c = compensated_add(total,total_c,weight)
        weighted,weighted_c = compensated_add(weighted,weighted_c,finite(value*weight))
    end
    total = finite(total+total_c)
    if total == 0 then return nil end
    return finite(finite(weighted+weighted_c)/total)
end
function stats.covariance(left,right)
    local a,b = stats.summary(left),stats.summary(right)
    if a.count ~= b.count then fail("arrays must have equal lengths") end
    if a.count == 0 then return nil end
    local sum,correction = 0,0
    for i = 1,a.count do
        local product = finite((rawget(left,i)-a.mean)*(rawget(right,i)-b.mean))
        sum,correction = compensated_add(sum,correction,product)
    end
    return finite(sum+correction)/a.count
end
function stats.correlation(left,right)
    local covariance = stats.covariance(left,right)
    if covariance == nil then return nil end
    local a,b = stats.stddev(left),stats.stddev(right)
    if a == 0 or b == 0 then return nil end
    return number.clamp(finite(covariance/a/b),-1,1)
end
function stats.normalize(values)
    local summary,result = stats.summary(values),setmetatable({},array_mt)
    for i = 1,summary.count do
        result[i] = summary.min == summary.max and 0 or number.remap(rawget(values,i),summary.min,summary.max,0,1)
    end
    return result
end

local function csv_delimiter(value)
    value = text_arg(value == nil and "," or value)
    local b = byte(value)
    if #value ~= 1 or value == '"' or (b ~= 9 and (b < 32 or b > 126)) then fail("expected a single tab or printable ASCII delimiter other than a quote") end
    return value
end
csv = {}
function csv.decode(value, delimiter)
    value,delimiter = text_arg(value),csv_delimiter(delimiter)
    local rows,i,length = setmetatable({},array_mt),1,#value
    while i <= length do
        local row = setmetatable({},array_mt)
        while true do
            local field
            if sub(value,i,i) == '"' then
                i = i+1
                local pieces = {}
                while true do
                    local quote = value:find('"',i,true)
                    if not quote then fail("unterminated quoted CSV field") end
                    pieces[#pieces+1] = sub(value,i,quote-1)
                    if sub(value,quote+1,quote+1) == '"' then
                        pieces[#pieces+1] = '"'
                        i = quote+2
                    else
                        i = quote+1
                        break
                    end
                end
                field = concat(pieces)
            else
                local start = i
                while i <= length do
                    local c = sub(value,i,i)
                    if c == delimiter or c == "\r" or c == "\n" then break end
                    if c == '"' then fail("unexpected quote in CSV field") end
                    i = i+1
                end
                field = sub(value,start,i-1)
            end
            row[#row+1] = field
            local c = sub(value,i,i)
            if c == delimiter then i = i+1
            elseif c == "\r" or c == "\n" then
                i = i+((c == "\r" and sub(value,i+1,i+1) == "\n") and 2 or 1)
                break
            elseif i > length then break
            else fail("unexpected data after quoted CSV field") end
        end
        rows[#rows+1] = row
    end
    return rows
end
function csv.encode(rows, delimiter)
    delimiter = csv_delimiter(delimiter)
    local result = {}
    for i = 1, dense_length(rows) do
        local row,fields = rawget(rows,i),{}
        local count = dense_length(row)
        if count == 0 then fail("CSV rows must have at least one field") end
        for j = 1, count do
            local value = rawget(row,j)
            if type(value) == "number" then value = format("%.17g",finite(value))
            elseif type(value) == "boolean" then value = tostring(value)
            else value = text_arg(value) end
            if value == "" or value:find(delimiter,1,true) or value:find('["\r\n]') then
                value = '"'..value:gsub('"','""')..'"'
            end
            fields[j] = value
        end
        result[i] = concat(fields,delimiter)
    end
    return concat(result,"\r\n")
end
local function csv_columns(columns)
    local count,seen = dense_length(columns),{}
    if count == 0 then fail("CSV requires at least one column") end
    for i = 1,count do
        local name = text_arg(rawget(columns,i))
        if name == "" or seen[name] then fail("CSV column names must be nonempty and unique") end
        seen[name] = true
    end
    return count
end
function csv.to_objects(rows)
    local result = setmetatable({},array_mt)
    local height = dense_length(rows)
    if height == 0 then return result end
    local columns = rawget(rows,1)
    local width = csv_columns(columns)
    for i = 2,height do
        local row,record = rawget(rows,i),{}
        if dense_length(row) ~= width then fail("CSV row length does not match header") end
        for j = 1,width do record[rawget(columns,j)] = text_arg(rawget(row,j)) end
        result[#result+1] = record
    end
    return result
end
function csv.from_objects(records,columns)
    local width = csv_columns(columns)
    local result,header = setmetatable({},array_mt),setmetatable({},array_mt)
    for j = 1,width do header[j] = rawget(columns,j) end
    result[1] = header
    for i = 1,dense_length(records) do
        local record,row = rawget(records,i),setmetatable({},array_mt)
        object.keys(record) -- Validate that the record is a string-keyed object.
        for j = 1,width do
            local value = rawget(record,header[j])
            if value == nil or rawequal(value,null) then value = "" end
            if type(value) == "number" then finite(value)
            elseif type(value) ~= "string" and type(value) ~= "boolean" then fail("CSV cells must be scalar values") end
            row[j] = value
        end
        result[#result+1] = row
    end
    return result
end

local function utf8_scan(text, position)
    local b = byte(text, position)
    if not b then return nil end
    if b < 128 then return 1, b end
    local width = b >= 194 and b <= 223 and 2 or b >= 224 and b <= 239 and 3 or b >= 240 and b <= 244 and 4
    if not width then return nil end
    local codepoint = b % 2^(7-width)
    for offset = 1, width - 1 do
        local c = byte(text, position + offset)
        if not c or c < 128 or c > 191 then return nil end
        codepoint = codepoint*64+c-128
    end
    local second = byte(text, position + 1)
    if (b == 224 and second < 160) or (b == 237 and second > 159) or
       (b == 240 and second < 144) or (b == 244 and second > 143) then return nil end
    return width, codepoint
end
local function utf8_width(text, position)
    local width = utf8_scan(text, position)
    if not width then fail("invalid UTF-8 at byte " .. position) end
    return width
end
local function integer(value, default)
    if value == nil then return default end
    if type(value) ~= "number" or value ~= value or value == huge or value == -huge or value ~= floor(value) then fail("expected an integer") end
    return value
end
function array.slice(values, first, last)
    local count,result = dense_length(values),{}
    first,last = integer(first,1),integer(last,count)
    if first < 0 then first = count+first+1 end
    if last < 0 then last = count+last+1 end
    for i = math.max(1,first),math.min(count,last) do result[#result+1] = rawget(values,i) end
    return result
end
function array.chunk(values,size)
    size = integer(size)
    if size == nil or size < 1 then fail("chunk size must be a positive integer") end
    local result,group = {},nil
    for i = 1,dense_length(values) do
        if (i-1)%size == 0 then group = {}; result[#result+1] = group end
        group[#group+1] = rawget(values,i)
    end
    return result
end

-- Minecraft data calculations only; these helpers never consult the game.
local function bounded_integer(value, minimum, maximum)
    value = integer(value)
    if value == nil or value < minimum or value > maximum then fail("integer is out of range") end
    return value
end
local function exact_integer(value)
    return bounded_integer(value,-9007199254740991,9007199254740991)
end
function number.gcd(a,b)
    a,b = math.abs(exact_integer(a)),math.abs(exact_integer(b))
    while b ~= 0 do a,b = b,math.fmod(a,b) end
    return a
end
function number.lcm(a,b)
    a,b = math.abs(exact_integer(a)),math.abs(exact_integer(b))
    if a == 0 or b == 0 then return 0 end
    return bounded_integer((a/number.gcd(a,b))*b,0,9007199254740991)
end
function number.divmod(a,b)
    a,b = exact_integer(a),exact_integer(b)
    if b == 0 then fail("divisor must not be zero") end
    local remainder = math.fmod(a,b)
    local quotient = (a-remainder)/b
    if remainder ~= 0 and (remainder < 0) ~= (b < 0) then remainder,quotient = remainder+b,quotient-1 end
    return quotient,remainder
end
function array.range(first,last,step)
    first,last,step = exact_integer(first),exact_integer(last),exact_integer(step == nil and 1 or step)
    if step == 0 then fail("range step must not be zero") end
    local result,value = {},first
    while (step > 0 and value <= last) or (step < 0 and value >= last) do
        if #result >= 65536 then fail("range exceeds 65536 values") end
        result[#result+1] = value
        value = value+step
    end
    return result
end
function array.repeat_value(value,count)
    count = bounded_integer(count,0,65536)
    if value == nil then fail("cannot repeat nil") end
    local result = {}
    for i = 1,count do result[i] = value end
    return result
end
local function padding(value,width,fill)
    value,fill = text_arg(value),text_arg(fill == nil and " " or fill)
    width = bounded_integer(width,0,1048576)
    if #fill ~= 1 then fail("padding fill must be exactly one byte") end
    return value,math.max(0,width-#value),fill
end
function text.pad_left(value,width,fill)
    value,width,fill = padding(value,width,fill)
    return string.rep(fill,width)..value
end
function text.pad_right(value,width,fill)
    value,width,fill = padding(value,width,fill)
    return value..string.rep(fill,width)
end
function text.center(value,width,fill)
    value,width,fill = padding(value,width,fill)
    local left = floor(width/2)
    return string.rep(fill,left)..value..string.rep(fill,width-left)
end
local function grid_dimensions(rows)
    local height = dense_length(rows)
    if height == 0 then return 0,0 end
    local width = dense_length(rawget(rows,1))
    if width == 0 or width*height > 65536 then fail("grid dimensions must contain 1 to 65536 cells") end
    for y = 2,height do
        if dense_length(rawget(rows,y)) ~= width then fail("grid rows must have equal lengths") end
    end
    return width,height
end
local function grid_rows(height)
    local result = setmetatable({},array_mt)
    for y = 1,height do result[y] = setmetatable({},array_mt) end
    return result
end
grid = {}
function grid.size(rows)
    local width,height = grid_dimensions(rows)
    return {width=width,height=height,cells=width*height}
end
function grid.new(width,height,fill)
    width,height = bounded_integer(width,1,65536),bounded_integer(height,1,65536)
    if width*height > 65536 then fail("grid exceeds 65536 cells") end
    if fill == nil then fill = 0 end
    local result = grid_rows(height)
    for y = 1,height do for x = 1,width do result[y][x] = fill end end
    return result
end
function grid.map(rows,callback)
    if type(callback) ~= "function" then fail("expected a callback") end
    local width,height = grid_dimensions(rows)
    local result = grid_rows(height)
    for y = 1,height do
        for x = 1,width do
            local value = callback(rawget(rawget(rows,y),x),x,y)
            if value == nil then fail("grid map callback must not return nil") end
            result[y][x] = value
        end
    end
    return result
end
function grid.rotate(rows,turns)
    turns = integer(turns,1)%4
    local width,height = grid_dimensions(rows)
    local result = grid_rows(turns%2 == 1 and width or height)
    for y = 1,height do
        for x = 1,width do
            local nx,ny = x,y
            if turns == 1 then nx,ny = height-y+1,x
            elseif turns == 2 then nx,ny = width-x+1,height-y+1
            elseif turns == 3 then nx,ny = y,width-x+1 end
            result[ny][nx] = rawget(rawget(rows,y),x)
        end
    end
    return result
end
function grid.transpose(rows)
    local width,height = grid_dimensions(rows)
    local result = grid_rows(width)
    for y = 1,height do for x = 1,width do result[x][y] = rawget(rawget(rows,y),x) end end
    return result
end
function grid.flip(rows,axis)
    if axis ~= "x" and axis ~= "y" then fail("grid axis must be x or y") end
    local width,height = grid_dimensions(rows)
    local result = grid_rows(height)
    for y = 1,height do
        for x = 1,width do
            local nx,ny = axis == "x" and width-x+1 or x,axis == "y" and height-y+1 or y
            result[ny][nx] = rawget(rawget(rows,y),x)
        end
    end
    return result
end
function grid.count(rows,target)
    local width,height = grid_dimensions(rows)
    local count = 0
    for y = 1,height do for x = 1,width do if rawequal(rawget(rawget(rows,y),x),target) then count = count+1 end end end
    return count
end
function grid.crop(rows,x,y,width,height)
    local source_w,source_h = grid_dimensions(rows)
    x,y = bounded_integer(x,1,source_w),bounded_integer(y,1,source_h)
    width,height = bounded_integer(width,1,source_w-x+1),bounded_integer(height,1,source_h-y+1)
    local result = grid_rows(height)
    for row = 1,height do for col = 1,width do result[row][col] = rawget(rawget(rows,y+row-1),x+col-1) end end
    return result
end
function grid.overlay(base,patch,x,y,transparent)
    local base_w,base_h = grid_dimensions(base)
    local patch_w,patch_h = grid_dimensions(patch)
    x,y = bounded_integer(x,1,base_w),bounded_integer(y,1,base_h)
    if x+patch_w-1 > base_w or y+patch_h-1 > base_h then fail("patch extends beyond base grid") end
    local result = grid.rotate(base,0)
    for row = 1,patch_h do
        for col = 1,patch_w do
            local value = rawget(rawget(patch,row),col)
            if transparent == nil or not rawequal(value,transparent) then result[y+row-1][x+col-1] = value end
        end
    end
    return result
end
function grid.from_text(value)
    value = text_arg(value)
    local result = setmetatable({},array_mt)
    if value == "" then return result end
    local lines = text.lines(value)
    if lines[#lines] == "" then lines[#lines] = nil end
    for i,line in ipairs(lines) do result[i] = utf8.chars(line) end
    grid_dimensions(result)
    return result
end
function grid.to_text(rows,separator)
    separator = text_arg(separator == nil and "" or separator)
    if separator:find("[\r\n]") then fail("grid separator must not contain newlines") end
    local width,height = grid_dimensions(rows)
    local lines = {}
    for y = 1,height do
        local cells = {}
        for x = 1,width do
            local value = text_arg(rawget(rawget(rows,y),x))
            if value:find("[\r\n]") then fail("grid cells must not contain newlines") end
            cells[x] = value
        end
        lines[y] = concat(cells,separator)
    end
    return concat(lines,"\n")
end
function grid.bounds(rows,empty)
    local width,height = grid_dimensions(rows)
    local min_x,min_y,max_x,max_y
    for y = 1,height do
        for x = 1,width do
            if not rawequal(rawget(rawget(rows,y),x),empty) then
                min_x = min_x and math.min(min_x,x) or x
                min_y = min_y and math.min(min_y,y) or y
                max_x = max_x and math.max(max_x,x) or x
                max_y = max_y and math.max(max_y,y) or y
            end
        end
    end
    if not min_x then return nil end
    return {min_x=min_x,min_y=min_y,max_x=max_x,max_y=max_y,width=max_x-min_x+1,height=max_y-min_y+1}
end
function grid.trim(rows,empty)
    local box = grid.bounds(rows,empty)
    if not box then return grid_rows(0) end
    return grid.crop(rows,box.min_x,box.min_y,box.width,box.height)
end
local function grid_component(rows,width,height,x,y,target,seen,visit)
    local queue,head = {(y-1)*width+x},1
    seen[queue[1]] = true
    local function enqueue(nx,ny)
        if nx < 1 or nx > width or ny < 1 or ny > height then return end
        local key = (ny-1)*width+nx
        if seen[key] or not rawequal(rawget(rawget(rows,ny),nx),target) then return end
        seen[key] = true
        queue[#queue+1] = key
    end
    while head <= #queue do
        local key = queue[head]-1
        local cx,cy = key%width+1,floor(key/width)+1
        if visit then visit(cx,cy) end
        enqueue(cx-1,cy);enqueue(cx+1,cy);enqueue(cx,cy-1);enqueue(cx,cy+1)
        head = head+1
    end
    return #queue
end
function grid.flood_fill(rows,x,y,replacement)
    local width,height = grid_dimensions(rows)
    x,y = bounded_integer(x,1,width),bounded_integer(y,1,height)
    if replacement == nil then fail("replacement must not be nil") end
    local result = grid.rotate(rows,0)
    local target = rawget(rawget(rows,y),x)
    grid_component(rows,width,height,x,y,target,{},function(cx,cy) result[cy][cx] = replacement end)
    return result
end
function grid.region_sizes(rows,target)
    local width,height = grid_dimensions(rows)
    local seen,result = {},setmetatable({},array_mt)
    for y = 1,height do
        for x = 1,width do
            local key = (y-1)*width+x
            if not seen[key] and rawequal(rawget(rawget(rows,y),x),target) then
                result[#result+1] = grid_component(rows,width,height,x,y,target,seen)
            end
        end
    end
    sort(result,function(a,b) return a>b end)
    return result
end
function grid.replace(rows,target,replacement)
    if replacement == nil then fail("replacement must not be nil") end
    return grid.map(rows,function(value)
        if rawequal(value,target) then return replacement end
        return value
    end)
end
function grid.resize(rows,width,height,fill)
    local old_w,old_h = grid_dimensions(rows)
    local result = grid.new(width,height,fill)
    for y = 1,math.min(old_h,height) do
        for x = 1,math.min(old_w,width) do result[y][x] = rawget(rawget(rows,y),x) end
    end
    return result
end
function grid.tile(rows,repeat_x,repeat_y)
    local width,height = grid_dimensions(rows)
    repeat_x,repeat_y = bounded_integer(repeat_x,1,65536),bounded_integer(repeat_y,1,65536)
    if width == 0 then return grid_rows(0) end
    if width*height*repeat_x*repeat_y > 65536 then fail("tiled grid exceeds 65536 cells") end
    local result = grid_rows(height*repeat_y)
    for y = 1,height*repeat_y do
        local row = rawget(rows,(y-1)%height+1)
        for x = 1,width*repeat_x do result[y][x] = rawget(row,(x-1)%width+1) end
    end
    return result
end

local function milliseconds(seconds)
    seconds = finite(seconds)
    if seconds < 0 then fail("duration must be nonnegative") end
    return bounded_integer(number.round(finite(seconds*1000)),0,9007199254740991)
end
duration = {}
function duration.parts(seconds)
    local ms = milliseconds(seconds)
    return {days=floor(ms/86400000),hours=floor(ms/3600000)%24,minutes=floor(ms/60000)%60,seconds=floor(ms/1000)%60,milliseconds=ms%1000}
end
function duration.from_parts(days,hours,minutes,seconds,millis)
    days = bounded_integer(days,0,9007199254740991)
    hours,minutes,seconds = bounded_integer(hours,0,23),bounded_integer(minutes,0,59),bounded_integer(seconds,0,59)
    millis = bounded_integer(millis == nil and 0 or millis,0,999)
    local ms = bounded_integer(days*86400000+hours*3600000+minutes*60000+seconds*1000+millis,0,9007199254740991)
    return ms/1000
end
function duration.format(seconds, include_milliseconds)
    if include_milliseconds ~= nil and type(include_milliseconds) ~= "boolean" then fail("expected a boolean milliseconds flag") end
    local p = duration.parts(seconds)
    local text = format("%02d:%02d:%02d",p.days*24+p.hours,p.minutes,p.seconds)
    return include_milliseconds and text..format(".%03d",p.milliseconds) or text
end
function duration.parse(value)
    local parts = text.split(text.trim(value),":")
    if #parts ~= 2 and #parts ~= 3 then fail("expected M:SS or H:MM:SS") end
    local tail = parts[#parts]
    local seconds,frac = tail:match("^(%d%d)%.(%d%d?%d?)$")
    if not seconds then seconds = tail:match("^(%d%d)$") end
    if not seconds then fail("invalid duration seconds") end
    seconds = bounded_integer(tonumber(seconds),0,59)
    local lead = parts[1]:match("^%d+$")
    if not lead then fail("invalid duration prefix") end
    local first = bounded_integer(tonumber(lead),0,9007199254740991)
    local total
    if #parts == 3 then
        local minute = parts[2]:match("^%d%d$")
        if not minute then fail("invalid duration minutes") end
        total = first*3600+bounded_integer(tonumber(minute),0,59)*60+seconds
    else total = first*60+seconds end
    local fraction = frac and tonumber(frac)*10^(3-#frac) or 0
    return bounded_integer(total*1000+fraction,0,9007199254740991)/1000
end
fmt = {}
function fmt.number(value,decimals)
    value = finite(value)
    decimals = bounded_integer(decimals == nil and 0 or decimals,0,15)
    local rendered = format("%."..decimals.."f",value)
    local sign,whole,fraction = rendered:match("^(-?)(%d+)(.*)$")
    local groups = {}
    while #whole > 3 do
        groups[#groups+1] = sub(whole,-3)
        whole = sub(whole,1,-4)
    end
    groups[#groups+1] = whole
    local result = {}
    for i = #groups,1,-1 do result[#result+1] = groups[i] end
    return sign..concat(result,",")..fraction
end
function fmt.percent(value,decimals)
    return fmt.number(finite(finite(value)*100),decimals == nil and 1 or decimals).."%"
end
function fmt.bytes(value,binary,decimals)
    value = finite(value)
    if value < 0 then fail("byte count must be nonnegative") end
    if binary ~= nil and type(binary) ~= "boolean" then fail("expected a boolean binary flag") end
    local base = binary == false and 1000 or 1024
    local units = binary == false and {"B","kB","MB","GB","TB","PB","EB"} or {"B","KiB","MiB","GiB","TiB","PiB","EiB"}
    local index = 1
    while value >= base and index < #units do value = value/base; index = index+1 end
    return fmt.number(value,decimals == nil and (index == 1 and 0 or 1) or decimals).." "..units[index]
end
color = {}
function color.rgb(r, g, b, a)
    return {r=bounded_integer(r,0,255), g=bounded_integer(g,0,255), b=bounded_integer(b,0,255), a=bounded_integer(a == nil and 255 or a,0,255)}
end
local function channels(value)
    if type(value) ~= "table" then fail("expected a color table") end
    local c = color.rgb(rawget(value,"r"), rawget(value,"g"), rawget(value,"b"), rawget(value,"a"))
    return c.r, c.g, c.b, c.a
end
function color.from_hex(value)
    local digits = text_arg(value):match("^#(%x+)$")
    if not digits or (#digits ~= 3 and #digits ~= 4 and #digits ~= 6 and #digits ~= 8) then fail("expected #RGB, #RGBA, #RRGGBB or #RRGGBBAA") end
    if #digits < 5 then digits = digits:gsub(".", "%0%0") end
    return color.rgb(tonumber(sub(digits,1,2),16), tonumber(sub(digits,3,4),16), tonumber(sub(digits,5,6),16), #digits == 8 and tonumber(sub(digits,7,8),16) or 255)
end
function color.to_hex(value, include_alpha)
    local r,g,b,a = channels(value)
    if include_alpha ~= nil and type(include_alpha) ~= "boolean" then fail("expected a boolean alpha flag") end
    local hex = format("#%02X%02X%02X",r,g,b)
    if include_alpha == true or (include_alpha == nil and a ~= 255) then hex = hex..format("%02X",a) end
    return hex
end
function color.from_argb(value)
    value = bounded_integer(value,-2147483648,4294967295)%4294967296
    return color.rgb(floor(value/65536)%256, floor(value/256)%256, value%256, floor(value/16777216))
end
function color.to_argb(value)
    local r,g,b,a = channels(value)
    return a*16777216+r*65536+g*256+b
end
function color.from_rgb24(value)
    return color.from_argb(4278190080+bounded_integer(value,0,16777215))
end
function color.to_rgb24(value)
    local r,g,b = channels(value)
    return r*65536+g*256+b
end
function color.mix(left, right, amount)
    amount = finite(amount)
    if amount < 0 or amount > 1 then fail("mix amount must be between 0 and 1") end
    local r,g,b,a = channels(left)
    local r2,g2,b2,a2 = channels(right)
    local function mix(x,y) return floor(x+(y-x)*amount+0.5) end
    return color.rgb(mix(r,r2),mix(g,g2),mix(b,b2),mix(a,a2))
end
function color.with_alpha(value, alpha)
    local r,g,b = channels(value)
    return color.rgb(r,g,b,bounded_integer(alpha,0,255))
end
function color.hsv(h,s,v,a)
    h,s,v = math.fmod(finite(h),360),finite(s),finite(v)
    if h < 0 then h = h+360 end
    if s < 0 or s > 1 or v < 0 or v > 1 then fail("saturation and value must be between 0 and 1") end
    local c = v*s
    local x = c*(1-math.abs((h/60)%2-1))
    local m = v-c
    local r,g,b
    if h < 60 then r,g,b = c,x,0
    elseif h < 120 then r,g,b = x,c,0
    elseif h < 180 then r,g,b = 0,c,x
    elseif h < 240 then r,g,b = 0,x,c
    elseif h < 300 then r,g,b = x,0,c
    else r,g,b = c,0,x end
    return color.rgb(floor((r+m)*255+0.5),floor((g+m)*255+0.5),floor((b+m)*255+0.5),a)
end
function color.to_hsv(value)
    local r,g,b,a = channels(value)
    r,g,b = r/255,g/255,b/255
    local v,minimum = math.max(r,g,b),math.min(r,g,b)
    local delta,h = v-minimum,0
    if delta ~= 0 then
        if v == r then h = ((g-b)/delta)%6
        elseif v == g then h = (b-r)/delta+2
        else h = (r-g)/delta+4 end
    end
    return {h=h*60,s=v == 0 and 0 or delta/v,v=v,a=a}
end
function color.composite(front, back)
    local r,g,b,a = channels(front)
    local r2,g2,b2,a2 = channels(back)
    local fa,ba = a/255,a2/255
    local alpha = fa+ba*(1-fa)
    if alpha == 0 then return color.rgb(0,0,0,0) end
    local function mix(x,y) return floor((x*fa+y*ba*(1-fa))/alpha+0.5) end
    return color.rgb(mix(r,r2),mix(g,g2),mix(b,b2),floor(alpha*255+0.5))
end
function color.gradient(left,right,count)
    count = bounded_integer(count,1,4096)
    channels(left);channels(right)
    local result = setmetatable({},array_mt)
    for i = 1,count do result[i] = color.mix(left,right,count == 1 and 0 or (i-1)/(count-1)) end
    return result
end
function color.invert(value)
    local r,g,b,a = channels(value)
    return color.rgb(255-r,255-g,255-b,a)
end
function color.brightness(value)
    local r,g,b = channels(value)
    return (0.299*r+0.587*g+0.114*b)/255
end
function color.grayscale(value)
    local _,_,_,a = channels(value)
    local gray = floor(color.brightness(value)*255+0.5)
    return color.rgb(gray,gray,gray,a)
end

local function horizontal(value)
    value = finite(value)
    if value < -30000000 or value >= 30000000 then fail("horizontal coordinate is out of range") end
    return value
end
minecraft = {}
function minecraft.strip_formatting(value)
    return (text_arg(value):gsub(char(194,167).."[0-9a-fk-orA-FK-OR]", ""))
end
function minecraft.block_position(x, y, z)
    return {x=floor(horizontal(x)), y=floor(finite(y)), z=floor(horizontal(z))}
end
function minecraft.chunk_position(x, z)
    return {x=floor(horizontal(x)/16), z=floor(horizontal(z)/16)}
end
function minecraft.chunk_key(chunk_x, chunk_z)
    return format("%d,%d",bounded_integer(chunk_x,-1875000,1874999),bounded_integer(chunk_z,-1875000,1874999))
end
function minecraft.parse_chunk_key(value)
    local x,z = text_arg(value):match("^(%-?%d+),(%-?%d+)$")
    if not x then fail("expected chunk key x,z") end
    return {x=bounded_integer(tonumber(x),-1875000,1874999),z=bounded_integer(tonumber(z),-1875000,1874999)}
end
function minecraft.chunk_local(x, z)
    return {x=floor(horizontal(x))%16, z=floor(horizontal(z))%16}
end
function minecraft.chunk_bounds(chunk_x, chunk_z)
    local x = bounded_integer(chunk_x, -1875000, 1874999)*16
    local z = bounded_integer(chunk_z, -1875000, 1874999)*16
    return {min_x=x, max_x=x+15, min_z=z, max_z=z+15}
end
function minecraft.region_position(x, z)
    return {x=floor(horizontal(x)/512), z=floor(horizontal(z)/512)}
end
function minecraft.chunk_region(chunk_x, chunk_z)
    return {x=floor(bounded_integer(chunk_x, -1875000, 1874999)/32), z=floor(bounded_integer(chunk_z, -1875000, 1874999)/32)}
end
function minecraft.region_local_chunk(chunk_x, chunk_z)
    return {x=bounded_integer(chunk_x, -1875000, 1874999)%32, z=bounded_integer(chunk_z, -1875000, 1874999)%32}
end
function minecraft.region_bounds(region_x, region_z)
    local x = bounded_integer(region_x, -58594, 58593)*512
    local z = bounded_integer(region_z, -58594, 58593)*512
    return {min_x=x, max_x=x+511, min_z=z, max_z=z+511}
end
local function build_point(value)
    if type(value) ~= "table" then fail("expected a block position") end
    return bounded_integer(rawget(value,"x"),-30000000,29999999), bounded_integer(rawget(value,"y"),0,255), bounded_integer(rawget(value,"z"),-30000000,29999999)
end
function minecraft.block_key(x,y,z)
    x,y,z = build_point({x=x,y=y,z=z})
    return format("%d,%d,%d",x,y,z)
end
function minecraft.parse_block_key(value)
    local x,y,z = text_arg(value):match("^(%-?%d+),(%-?%d+),(%-?%d+)$")
    if not x then fail("expected block key x,y,z") end
    x,y,z = build_point({x=tonumber(x),y=tonumber(y),z=tonumber(z)})
    return {x=x,y=y,z=z}
end
local function build_bounds(min_x,min_y,min_z,max_x,max_y,max_z)
    local width,height,depth = max_x-min_x+1,max_y-min_y+1,max_z-min_z+1
    local volume = width*height*depth
    if volume > 9007199254740991 then fail("cuboid volume exceeds exact integer range") end
    return {min_x=min_x,min_y=min_y,min_z=min_z,max_x=max_x,max_y=max_y,max_z=max_z,width=width,height=height,depth=depth,volume=volume}
end
local function checked_cuboid(box)
    if type(box) ~= "table" then fail("expected a cuboid") end
    local min_x,min_y,min_z = build_point({x=rawget(box,"min_x"),y=rawget(box,"min_y"),z=rawget(box,"min_z")})
    local max_x,max_y,max_z = build_point({x=rawget(box,"max_x"),y=rawget(box,"max_y"),z=rawget(box,"max_z")})
    if min_x > max_x or min_y > max_y or min_z > max_z then fail("cuboid bounds are reversed") end
    return build_bounds(min_x,min_y,min_z,max_x,max_y,max_z)
end
function minecraft.cuboid(first, second)
    local x,y,z = build_point(first)
    local x2,y2,z2 = build_point(second)
    return build_bounds(math.min(x,x2),math.min(y,y2),math.min(z,z2),math.max(x,x2),math.max(y,y2),math.max(z,z2))
end
function minecraft.cuboid_contains(box, point)
    box = checked_cuboid(box)
    local x,y,z = build_point(point)
    return x >= box.min_x and x <= box.max_x and y >= box.min_y and y <= box.max_y and z >= box.min_z and z <= box.max_z
end
function minecraft.cuboid_intersection(left, right)
    left,right = checked_cuboid(left),checked_cuboid(right)
    local min_x,min_y,min_z = math.max(left.min_x,right.min_x),math.max(left.min_y,right.min_y),math.max(left.min_z,right.min_z)
    local max_x,max_y,max_z = math.min(left.max_x,right.max_x),math.min(left.max_y,right.max_y),math.min(left.max_z,right.max_z)
    if min_x > max_x or min_y > max_y or min_z > max_z then return nil end
    return build_bounds(min_x,min_y,min_z,max_x,max_y,max_z)
end
function minecraft.cuboid_chunk_span(box)
    box = checked_cuboid(box)
    local min_x,max_x,min_z,max_z = floor(box.min_x/16),floor(box.max_x/16),floor(box.min_z/16),floor(box.max_z/16)
    return {min_x=min_x,max_x=max_x,min_z=min_z,max_z=max_z,count=(max_x-min_x+1)*(max_z-min_z+1)}
end
function minecraft.cuboid_materials(box, thickness)
    box = checked_cuboid(box)
    thickness = bounded_integer(thickness == nil and 1 or thickness,1,30000000)
    local w,h,d = box.width,box.height,box.depth
    local inner_w,inner_h,inner_d = math.max(0,w-2*thickness),math.max(0,h-2*thickness),math.max(0,d-2*thickness)
    local layer = w*d*math.min(h,thickness)
    return {solid=box.volume,shell=box.volume-inner_w*inner_h*inner_d,walls=box.volume-inner_w*h*inner_d,floor=layer,roof=layer}
end
local function disk_count(radius)
    if radius < 0 then return 0 end
    local count = 0
    for x = -radius,radius do count = count+2*floor(math.sqrt(radius*radius-x*x))+1 end
    return count
end
function minecraft.circle_layout(radius,thickness)
    radius = bounded_integer(radius,0,127)
    local inner = thickness == nil and -1 or radius-bounded_integer(thickness,1,128)
    local result = grid.new(2*radius+1,2*radius+1,false)
    for z = -radius,radius do
        for x = -radius,radius do
            local squared = x*x+z*z
            result[z+radius+1][x+radius+1] = squared <= radius*radius and (inner < 0 or squared > inner*inner)
        end
    end
    return result
end
function minecraft.cylinder_materials(radius,height,thickness)
    radius = bounded_integer(radius,0,127)
    height = bounded_integer(height,1,256)
    thickness = bounded_integer(thickness == nil and 1 or thickness,1,128)
    local disk = disk_count(radius)
    local ring = disk-disk_count(radius-thickness)
    return {solid=disk*height,walls=ring*height,floor=disk,roof=disk,shell=disk*math.min(height,2)+ring*math.max(0,height-2)}
end
local function sphere_count(radius)
    if radius < 0 then return 0 end
    local count,squared = 0,radius*radius
    for x = -radius,radius do
        local zmax = floor(math.sqrt(squared-x*x))
        for z = -zmax,zmax do count = count+2*floor(math.sqrt(squared-x*x-z*z))+1 end
    end
    return count
end
function minecraft.sphere_materials(radius,thickness)
    radius = bounded_integer(radius,0,127)
    thickness = bounded_integer(thickness == nil and 1 or thickness,1,128)
    local solid = sphere_count(radius)
    return {solid=solid,shell=solid-sphere_count(radius-thickness)}
end
function minecraft.clock(ticks)
    ticks = bounded_integer(ticks, -9007199254740991, 9007199254740991)
    local tick = ticks%24000
    local minutes = (floor(tick*1440/24000)+360)%1440
    return {day=floor(ticks/24000), tick=tick, hour=floor(minutes/60), minute=minutes%60}
end
function minecraft.clock_text(ticks)
    local clock = minecraft.clock(ticks)
    return format("%02d:%02d",clock.hour,clock.minute)
end
function minecraft.ticks_to_seconds(ticks)
    return bounded_integer(ticks,0,9007199254740991)/20
end
function minecraft.seconds_to_ticks(seconds)
    seconds = finite(seconds)
    if seconds < 0 then fail("duration must be nonnegative") end
    return bounded_integer(number.round(finite(seconds*20)),0,9007199254740991)
end
function minecraft.convert_dimension(x, z, from, to)
    x, z = horizontal(x), horizontal(z)
    if (from ~= -1 and from ~= 0) or (to ~= -1 and to ~= 0) then fail("only Overworld (0) and Nether (-1) coordinates are supported") end
    local scale = from == to and 1 or from == 0 and 1/8 or 8
    return {x=x*scale, z=z*scale}
end
local function inventory_details(items, capacity, require_names)
    capacity = bounded_integer(capacity == nil and 36 or capacity, 0, 1000000)
    local counts, slots, total, occupied = {}, {}, 0, dense_length(items)
    if occupied > capacity then fail("inventory contains more entries than slots") end
    for i = 1, occupied do
        local item = rawget(items, i)
        if type(item) ~= "table" then fail("expected an inventory item") end
        local slot = bounded_integer(rawget(item, "slot"), 0, capacity-1)
        local count = bounded_integer(rawget(item, "count"), 1, 2147483647)
        local name = rawget(item, "name")
        if require_names~=false then
            name=text_arg(name)
            if name=="" then fail("item name must not be empty") end
        elseif type(name)~="string" then name="" end
        if slots[slot] then fail("duplicate inventory slot") end
        slots[slot] = item
        counts[name] = (counts[name] or 0)+count
        total = total+count
    end
    return {occupied=occupied, free=capacity-occupied, total_items=total, counts=counts}, slots
end
function minecraft.inventory_summary(items, capacity)
    local summary = inventory_details(items, capacity)
    return summary
end
function minecraft.inventory_free_slots(items, capacity)
    capacity = bounded_integer(capacity == nil and 36 or capacity, 0, 4096)
    local _, slots = inventory_details(items, capacity)
    local free = setmetatable({}, array_mt)
    for slot = 0, capacity-1 do
        if not slots[slot] then free[#free+1] = slot end
    end
    return free
end
function minecraft.inventory_slot(items, slot, capacity)
    capacity = bounded_integer(capacity == nil and 36 or capacity, 0, 1000000)
    slot = bounded_integer(slot, 0, capacity-1)
    local _, slots = inventory_details(items, capacity)
    return slots[slot]
end
local function item_damage(item)
    local damage = rawget(item,"damage")
    return bounded_integer(damage == nil and 0 or damage,-2147483648,2147483647)
end
local function registry_name(value)
    value=text_arg(value)
    local colon=value:find(":",1,true)
    if not colon or colon==1 or colon==#value or value:find("%c") then fail("expected a namespaced item registry name") end
    return value
end
function minecraft.nbt_get(tag,path)
    if type(path)~="table" then fail("NBT path must be a dense array") end
    local count=0
    for index,step in pairs(path) do
        if type(index)~="number" or index<1 or index>16 or index~=floor(index) then fail("NBT path must have at most 16 dense steps") end
        if type(step)~="string" and (type(step)~="number" or step<1 or step>4096 or step~=floor(step)) then fail("NBT path steps must be compound keys or one-based list indices") end
        count=count+1
    end
    for index=1,count do if rawget(path,index)==nil then fail("NBT path must be a dense array") end end
    for index=1,count do
        if tag==nil then return nil end
        if type(tag)~="table" or type(tag.type)~="string" then fail("expected a typed NBT node") end
        local step=path[index]
        if tag.type=="compound" then
            if type(step)~="string" then return nil end
        elseif tag.type=="list" then
            if type(step)~="number" then return nil end
        else return nil end
        if type(tag.value)~="table" then fail("invalid NBT container value") end
        tag=rawget(tag.value,step)
    end
    if tag~=nil and (type(tag)~="table" or type(tag.type)~="string") then fail("expected a typed NBT node") end
    return tag
end

function minecraft.inventory_find(items, name, damage, capacity)
    name=registry_name(name)
    if damage~=nil then damage=bounded_integer(damage,-2147483648,2147483647) end
    local _,slots=inventory_details(items,capacity,false)
    local result=setmetatable({},array_mt)
    for _,item in pairs(slots) do
        local candidate=registry_name(rawget(item,"registry_name"))
        local subtype=item_damage(item)
        if candidate==name and (damage==nil or damage==subtype) then result[#result+1]=item end
    end
    sort(result,function(a,b) return rawget(a,"slot")<rawget(b,"slot") end)
    return result
end
function minecraft.inventory_count(items, name, damage, capacity)
    local total=0
    for _,item in ipairs(minecraft.inventory_find(items,name,damage,capacity)) do total=total+rawget(item,"count") end
    return total
end
local function registry_inventory(items,capacity)
    local _,slots=inventory_details(items,capacity,false)
    local result=setmetatable({},array_mt)
    for _,item in pairs(slots) do
        result[#result+1]={slot=rawget(item,"slot"),name=registry_name(rawget(item,"registry_name")),count=rawget(item,"count"),damage=item_damage(item)}
    end
    return result
end
local function inventory_identity(identity)
    if identity==nil then return "name" end
    if identity~="name" and identity~="registry" then fail("inventory identity must be name or registry") end
    return identity
end
function minecraft.inventory_diff(before, after, capacity, identity)
    identity=inventory_identity(identity)
    if identity=="registry" then before,after=registry_inventory(before,capacity),registry_inventory(after,capacity) end
    local old,old_slots = inventory_details(before,capacity)
    local new,new_slots = inventory_details(after,capacity)
    local added,removed,changed = {},{},setmetatable({},array_mt)
    for name,count in pairs(new.counts) do
        local delta = count-(old.counts[name] or 0)
        if delta > 0 then added[name] = delta end
    end
    for name,count in pairs(old.counts) do
        local delta = count-(new.counts[name] or 0)
        if delta > 0 then removed[name] = delta end
    end
    local all_slots = {}
    for slot,item in pairs(old_slots) do item_damage(item); all_slots[slot] = true end
    for slot,item in pairs(new_slots) do item_damage(item); all_slots[slot] = true end
    for slot in pairs(all_slots) do
        local a,b = old_slots[slot],new_slots[slot]
        if not a or not b or rawget(a,"name") ~= rawget(b,"name") or rawget(a,"count") ~= rawget(b,"count") or item_damage(a) ~= item_damage(b) then
            changed[#changed+1] = slot
        end
    end
    sort(changed)
    return {added=added,removed=removed,changed_slots=changed,net_items=new.total_items-old.total_items}
end
function minecraft.inventory_groups(items, capacity, identity)
    identity=inventory_identity(identity)
    if identity=="registry" then items=registry_inventory(items,capacity) end
    local _,slots = inventory_details(items,capacity)
    local names,result = {},setmetatable({},array_mt)
    for slot,item in pairs(slots) do
        local name,damage = rawget(item,"name"),item_damage(item)
        local variants = names[name]
        if not variants then variants = {}; names[name] = variants end
        local group = variants[damage]
        if not group then
            group = {name=name,damage=damage,count=0,slots=setmetatable({},array_mt)}
            variants[damage] = group
            result[#result+1] = group
        end
        group.count = group.count+rawget(item,"count")
        group.slots[#group.slots+1] = slot
    end
    for _,group in ipairs(result) do sort(group.slots) end
    sort(result,function(a,b) return a.name == b.name and a.damage < b.damage or a.name < b.name end)
    if identity=="registry" then for _,group in ipairs(result) do group.registry_name=group.name; group.name=nil end end
    return result
end
-- API 35 compatibility aliases; new scripts select identity on the main helpers.
function minecraft.inventory_groups_by_registry(items,capacity)
    return minecraft.inventory_groups(items,capacity,"registry")
end
function minecraft.inventory_diff_by_registry(before,after,capacity)
    return minecraft.inventory_diff(before,after,capacity,"registry")
end
function minecraft.stack_plan(count, max_stack)
    count = bounded_integer(count, 0, 2147483647)
    max_stack = bounded_integer(max_stack == nil and 64 or max_stack, 1, 2147483647)
    local full, remainder = floor(count/max_stack), count%max_stack
    return {full=full, remainder=remainder, stacks=full+(remainder > 0 and 1 or 0)}
end
local function recipe_details(recipe)
    if type(recipe) ~= "table" then fail("expected a recipe") end
    local output = bounded_integer(rawget(recipe,"output_count"),1,2147483647)
    local ingredients = rawget(recipe,"ingredients")
    local keys = object.keys(ingredients)
    if #keys == 0 then fail("recipe ingredients must not be empty") end
    for _, key in ipairs(keys) do
        if key == "" then fail("ingredient name must not be empty") end
        bounded_integer(rawget(ingredients,key),1,2147483647)
    end
    return output,ingredients,keys
end
local function available_counts(value)
    for _, key in ipairs(object.keys(value)) do bounded_integer(rawget(value,key),0,2147483647) end
    return value
end
local function exact_count(value)
    if value > 9007199254740991 then fail("item count exceeds exact integer range") end
    return value
end
local function recipe_identifier(value)
    value=text_arg(value)
    if #value>1024 or not value:match("^[^:%c]+:[^:%c]+$") or not utf8.len(value) then fail("invalid recipe item identifier") end
    return value
end
local function discovered_recipe(recipe,available)
    if rawget(recipe,"supported")~=true then fail("recipe ingredients are unavailable for this custom or dynamic recipe") end
    local kind,ingredients=rawget(recipe,"kind"),rawget(recipe,"ingredients")
    if kind~="shaped" and kind~="shapeless" then fail("invalid discovered recipe kind") end
    local cells=9
    if kind=="shaped" then cells=bounded_integer(rawget(recipe,"width"),1,3)*bounded_integer(rawget(recipe,"height"),1,3) end
    local count=dense_length(ingredients)
    if count<1 or count>9 then fail("recipe must contain 1 to 9 ingredients") end
    local output=rawget(recipe,"output")
    if type(output)~="table" then fail("missing recipe output") end
    local output_count=bounded_integer(rawget(output,"count"),1,2147483647)
    local needs,seen={},{}
    for i=1,count do
        local ingredient=rawget(ingredients,i)
        if type(ingredient)~="table" or rawget(ingredient,"count")~=1 then fail("invalid recipe ingredient") end
        local slot=bounded_integer(rawget(ingredient,"slot"),1,cells)
        if seen[slot] then fail("duplicate recipe ingredient slot") end;seen[slot]=true
        local options,choices=rawget(ingredient,"options"),{}
        local size=dense_length(options);if size>256 then fail("recipe alternatives exceed 256") end
        for j=1,size do
            local option=rawget(options,j);if type(option)~="table" then fail("invalid recipe alternative") end
            local damage=bounded_integer(rawget(option,"damage"),-2147483648,2147483647)
            if rawget(option,"wildcard")~=(damage==32767) then fail("invalid recipe wildcard") end
            choices[j]={name=recipe_identifier(rawget(option,"registry_name")),damage=damage}
        end
        needs[i]={slot=slot,options=choices}
    end
    local size=dense_length(available);if size>128 then fail("recipe inventory exceeds 128 stacks") end
    local items,total,slots={},0,{}
    for i=1,size do
        local item=rawget(available,i);if type(item)~="table" then fail("invalid recipe inventory stack") end
        local slot,amount=bounded_integer(rawget(item,"slot"),0,32767),bounded_integer(rawget(item,"count"),0,2147483647)
        if slots[slot] then fail("duplicate inventory slot") end;slots[slot]=true
        items[i]={slot=slot,name=recipe_identifier(rawget(item,"registry_name")),damage=bounded_integer(rawget(item,"damage"),-2147483648,2147483647),count=amount}
        total=total+amount
    end
    return {output=output_count,needs=needs,items=items,total=total}
end
local function allocate_recipe(recipe,crafts)
    local needs,items=recipe.needs,recipe.items
    local sink=#items+#needs+2
    local graph={};for i=1,sink do graph[i]={} end
    local function edge(a,b,amount)
        local forward,back={to=b,capacity=amount,reverse=#graph[b]+1},{to=a,capacity=0,reverse=#graph[a]+1}
        graph[a][#graph[a]+1]=forward;graph[b][#graph[b]+1]=back
        return forward
    end
    local supplies,demands={},{}
    for i,item in ipairs(items)do
        edge(1,i+1,item.count);supplies[i]={}
        for j,need in ipairs(needs)do
            for _,option in ipairs(need.options)do
                if item.name==option.name and (option.damage==32767 or option.damage==item.damage) then
                    supplies[i][j]=edge(i+1,#items+1+j,item.count);break
                end
            end
        end
    end
    for j=1,#needs do demands[j]=edge(#items+1+j,sink,crafts) end
    while true do
        local queue,head,parents={1},1,{[1]=true}
        while head<=#queue and not parents[sink]do
            local at=queue[head];head=head+1
            for _,e in ipairs(graph[at])do
                if e.capacity>0 and not parents[e.to] then parents[e.to]={at=at,edge=e};queue[#queue+1]=e.to end
            end
        end
        if not parents[sink] then break end
        local amount,at=math.huge,sink
        while at~=1 do local p=parents[at];amount=math.min(amount,p.edge.capacity);at=p.at end
        at=sink
        while at~=1 do local p=parents[at];p.edge.capacity=p.edge.capacity-amount;local back=graph[at][p.edge.reverse];back.capacity=back.capacity+amount;at=p.at end
    end
    local required,missing,allocations=json.array(),json.array(),json.array()
    for j,need in ipairs(needs)do
        required[j]={ingredient=need.slot,count=crafts}
        if demands[j].capacity>0 then missing[#missing+1]={ingredient=need.slot,count=demands[j].capacity} end
    end
    for i,item in ipairs(items)do for j,need in ipairs(needs)do
        local e=supplies[i][j]
        if e and e.capacity<item.count then allocations[#allocations+1]={ingredient=need.slot,slot=item.slot,count=item.count-e.capacity} end
    end end
    return {crafts=crafts,produced=exact_count(crafts*recipe.output),required=required,missing=missing,allocations=allocations,craftable=#missing==0}
end
function minecraft.recipe_plan(recipe, target, available)
    target = bounded_integer(target,0,2147483647)
    if type(recipe)=="table" and rawget(recipe,"supported")~=nil then
        local description=discovered_recipe(recipe,available==nil and {} or available)
        local plan=allocate_recipe(description,math.ceil(target/description.output));plan.extra=plan.produced-target;return plan
    end
    available = available_counts(available == nil and {} or available)
    local output,ingredients,keys = recipe_details(recipe)
    local crafts = math.ceil(target/output)
    local produced = exact_count(crafts*output)
    local required,missing = {},{}
    for _, key in ipairs(keys) do
        local amount = exact_count(rawget(ingredients,key)*crafts)
        required[key] = amount
        local shortage = amount-(rawget(available,key) or 0)
        if shortage > 0 then missing[key] = shortage end
    end
    return {crafts=crafts,produced=produced,extra=produced-target,required=required,missing=missing}
end
function minecraft.recipe_capacity(recipe, available)
    if type(recipe)=="table" and rawget(recipe,"supported")~=nil then
        local description=discovered_recipe(recipe,available)
        local low,high=0,floor(description.total/#description.needs)
        while low<high do local mid=math.ceil((low+high)/2);if allocate_recipe(description,mid).craftable then low=mid else high=mid-1 end end
        return {crafts=low,produced=exact_count(low*description.output)}
    end
    available = available_counts(available)
    local output,ingredients,keys = recipe_details(recipe)
    local crafts = math.huge
    for _, key in ipairs(keys) do crafts = math.min(crafts,floor((rawget(available,key) or 0)/rawget(ingredients,key))) end
    return {crafts=crafts,produced=exact_count(crafts*output)}
end
local function blueprint_dimensions(layers)
    local height = dense_length(layers)
    if height == 0 then return 0,0,0 end
    local width,depth = grid_dimensions(rawget(layers,1))
    if width == 0 or width*depth*height > 65536 then fail("blueprint must contain 1 to 65536 cells") end
    for y = 2,height do
        local w,d = grid_dimensions(rawget(layers,y))
        if w ~= width or d ~= depth then fail("blueprint layers must have equal dimensions") end
    end
    return width,depth,height
end
function minecraft.blueprint_materials(layers,palette,empty)
    empty = text_arg(empty == nil and "." or empty)
    for _,token in ipairs(object.keys(palette)) do
        if text_arg(rawget(palette,token)) == "" then fail("material names must not be empty") end
    end
    local width,depth,height = blueprint_dimensions(layers)
    local blocks,counts = 0,{}
    for y = 1,height do
        local layer = rawget(layers,y)
        for z = 1,depth do
            for x = 1,width do
                local token = text_arg(rawget(rawget(layer,z),x))
                if token ~= empty then
                    local material = rawget(palette,token)
                    if not material then fail("unknown blueprint token: "..token) end
                    counts[material] = (counts[material] or 0)+1
                    blocks = blocks+1
                end
            end
        end
    end
    return {width=width,depth=depth,height=height,blocks=blocks,empty=width*depth*height-blocks,counts=counts}
end
function minecraft.blueprint_rotate(layers,turns)
    local _,_,height = blueprint_dimensions(layers)
    turns = integer(turns,1)
    local result = setmetatable({},array_mt)
    for y = 1,height do result[y] = grid.rotate(rawget(layers,y),turns) end
    return result
end
function minecraft.blueprint_flip(layers,axis)
    if axis ~= "x" and axis ~= "y" and axis ~= "z" then fail("blueprint axis must be x, y or z") end
    local _,_,height = blueprint_dimensions(layers)
    local result = setmetatable({},array_mt)
    for y = 1,height do
        local layer = rawget(layers,y)
        if axis == "y" then result[height-y+1] = grid.rotate(layer,0)
        else result[y] = grid.flip(layer,axis == "x" and "x" or "y") end
    end
    return result
end
function minecraft.blueprint_heightmap(layers,empty)
    if empty == nil then empty = "." end
    local width,depth,height = blueprint_dimensions(layers)
    if height == 0 then return setmetatable({},array_mt) end
    local result = grid.new(width,depth,0)
    for y = 1,height do
        local layer = rawget(layers,y)
        for z = 1,depth do
            for x = 1,width do
                if not rawequal(rawget(rawget(layer,z),x),empty) then result[z][x] = y end
            end
        end
    end
    return result
end
function minecraft.material_shortages(required,available)
    required,available = available_counts(required),available_counts(available)
    local missing = {}
    for _,name in ipairs(object.keys(required)) do
        local shortage = rawget(required,name)-(rawget(available,name) or 0)
        if shortage > 0 then missing[name] = shortage end
    end
    return missing
end
function minecraft.material_merge(left,right)
    left,right = available_counts(left),available_counts(right)
    local result = {}
    for _,counts in ipairs({left,right}) do
        for _,name in ipairs(object.keys(counts)) do
            result[name] = bounded_integer((result[name] or 0)+rawget(counts,name),0,2147483647)
        end
    end
    return result
end
function minecraft.material_scale(counts,copies)
    counts = available_counts(counts)
    copies = bounded_integer(copies,0,2147483647)
    local result = {}
    for _,name in ipairs(object.keys(counts)) do
        result[name] = bounded_integer(rawget(counts,name)*copies,0,2147483647)
    end
    return result
end
function minecraft.material_total(counts)
    counts = available_counts(counts)
    local total = 0
    for _,name in ipairs(object.keys(counts)) do total = exact_count(total+rawget(counts,name)) end
    return total
end
function minecraft.material_stacks(counts,limits)
    counts = available_counts(counts)
    limits = limits == nil and {} or limits
    for _,name in ipairs(object.keys(limits)) do bounded_integer(rawget(limits,name),1,2147483647) end
    local materials,total = {},0
    for _,name in ipairs(object.keys(counts)) do
        local plan = minecraft.stack_plan(rawget(counts,name),rawget(limits,name))
        materials[name] = plan
        total = exact_count(total+plan.stacks)
    end
    return {materials=materials,total_stacks=total}
end

local function utf8_text(text)
    if type(text) ~= "string" then fail("expected a UTF-8 string") end
    return #text
end
local function relative(position, length)
    return position < 0 and length+position+1 or position
end
utf8 = {charpattern="[%z\1-\127\194-\244][\128-\191]*"}
function utf8.char(...)
    local out = {}
    for i = 1, select("#", ...) do
        local codepoint = integer((select(i, ...)))
        if not codepoint or codepoint < 0 or codepoint > 1114111 or (codepoint >= 55296 and codepoint <= 57343) then fail("codepoint is not a Unicode scalar value") end
        if codepoint < 128 then out[i] = char(codepoint)
        elseif codepoint < 2048 then out[i] = char(192+floor(codepoint/64),128+codepoint%64)
        elseif codepoint < 65536 then out[i] = char(224+floor(codepoint/4096),128+floor(codepoint/64)%64,128+codepoint%64)
        else out[i] = char(240+floor(codepoint/262144),128+floor(codepoint/4096)%64,128+floor(codepoint/64)%64,128+codepoint%64) end
    end
    return concat(out)
end
function utf8.len(text, first, last)
    local length = utf8_text(text)
    first, last = relative(integer(first,1),length), relative(integer(last,-1),length)
    if first < 1 or first > length+1 or last > length then fail("UTF-8 position is out of bounds") end
    local count = 0
    while first <= last do
        local width = utf8_scan(text,first)
        if not width then return nil, first end
        count, first = count+1, first+width
    end
    return count
end
function utf8.codepoint(text, first, last)
    local length = utf8_text(text)
    first = relative(integer(first,1),length)
    last = relative(integer(last,first),length)
    if first < 1 or first > length+1 or last > length then fail("UTF-8 position is out of bounds") end
    local out = {}
    while first <= last do
        local width, value = utf8_scan(text,first)
        if not width then fail("invalid UTF-8 at byte "..first) end
        out[#out+1], first = value, first+width
    end
    return unpack(out)
end
local function utf8_iterator(text, previous)
    previous = integer(previous,0)
    local position = previous == 0 and 1 or previous+utf8_width(text,previous)
    if position > #text then return nil end
    local width, codepoint = utf8_scan(text,position)
    if not width then fail("invalid UTF-8 at byte "..position) end
    return position, codepoint
end
function utf8.codes(text)
    utf8_text(text)
    return utf8_iterator, text, 0
end
function utf8.offset(text, count, position)
    local length = utf8_text(text)
    count = integer(count)
    if count == nil then fail("expected an integer") end
    position = relative(integer(position,count >= 0 and 1 or length+1),length)
    if position < 1 or position > length+1 then fail("UTF-8 position is out of bounds") end
    local function continuation(index)
        local b = byte(text,index)
        return b and b >= 128 and b <= 191
    end
    if count == 0 then
        while position > 1 and continuation(position) do position = position-1 end
        return position
    end
    if continuation(position) then fail("initial position is a UTF-8 continuation byte") end
    if count < 0 then
        while count < 0 and position > 1 do
            position = position-1
            while position > 1 and continuation(position) do position = position-1 end
            count = count+1
        end
    else
        count = count-1
        while count > 0 and position <= length do
            position = position+1
            while continuation(position) do position = position+1 end
            count = count-1
        end
    end
    if count == 0 then return position end
end
function utf8.valid(value)
    local count,invalid = utf8.len(value)
    return count ~= nil,invalid
end
function utf8.sub(value, first, last)
    local count,invalid = utf8.len(value)
    if count == nil then fail("invalid UTF-8 at byte "..invalid) end
    first,last = relative(integer(first,1),count),relative(integer(last,count),count)
    first,last = math.max(first,1),math.min(last,count)
    if first > last then return "" end
    return sub(value,utf8.offset(value,first),utf8.offset(value,last+1)-1)
end
function utf8.chars(value)
    local length,result,i = utf8_text(value),setmetatable({},array_mt),1
    while i <= length do
        local width = utf8_width(value,i)
        result[#result+1] = sub(value,i,i+width-1)
        i = i+width
    end
    return result
end
function utf8.reverse(value)
    local characters = utf8.chars(value)
    local result = {}
    for i = #characters,1,-1 do result[#result+1] = characters[i] end
    return concat(result)
end
local function unicode_length(value)
    local count,invalid = utf8.len(value)
    if count == nil then fail("invalid UTF-8 at byte "..invalid) end
    return count
end
local function unicode_padding(value,width,fill)
    fill = text_arg(fill == nil and " " or fill)
    width = bounded_integer(width,0,1048576)
    if unicode_length(fill) ~= 1 then fail("padding fill must be exactly one code point") end
    return value,math.max(0,width-unicode_length(value)),fill
end
function utf8.pad_left(value,width,fill)
    value,width,fill = unicode_padding(value,width,fill)
    return string.rep(fill,width)..value
end
function utf8.pad_right(value,width,fill)
    value,width,fill = unicode_padding(value,width,fill)
    return value..string.rep(fill,width)
end
function utf8.center(value,width,fill)
    value,width,fill = unicode_padding(value,width,fill)
    local left = floor(width/2)
    return string.rep(fill,left)..value..string.rep(fill,width-left)
end
function utf8.truncate(value,width,suffix)
    width = bounded_integer(width,0,1048576)
    suffix = text_arg(suffix == nil and utf8.char(8230) or suffix)
    local count,suffix_count = unicode_length(value),unicode_length(suffix)
    if count <= width then return value end
    if suffix_count >= width then return utf8.sub(suffix,1,width) end
    return utf8.sub(value,1,width-suffix_count)..suffix
end
local escapes = { [8]="\\b", [9]="\\t", [10]="\\n", [12]="\\f", [13]="\\r", [34]='\\"', [92]="\\\\" }
local function quote(text, progress)
    if progress then progress(#text) end
    local checkpoint = 513
    local out, start, i = {'"'}, 1, 1
    while i <= #text do
        if progress and i >= checkpoint then progress(); checkpoint = i + 512 end
        local b = byte(text, i)
        if b < 32 or escapes[b] then
            out[#out+1] = sub(text, start, i-1)
            out[#out+1] = escapes[b] or format("\\u%04x", b)
            i = i + 1; start = i
        else i = i + utf8_width(text, i) end
    end
    out[#out+1] = sub(text, start); out[#out+1] = '"'
    return concat(out)
end
function json.array(value)
    if value == nil then value = {} end
    if type(value) ~= "table" then fail("json.array expects a table") end
    return setmetatable(value, array_mt)
end
local function encode_json(value, indent, progress)
    if progress then
        local yield,work=progress,0
        progress=function(amount) work=work+(amount or 512);if work>=512 then work=work%512;yield() end end
    end
    local seen,steps = {},0
    local function encode(item, depth)
        steps=steps+1;if progress and steps%128==0 then progress() end
        if item == null or item == nil then return "null" end
        local kind = type(item)
        if kind == "string" then return quote(item,progress) end
        if kind == "boolean" then return item and "true" or "false" end
        if kind == "number" then
            if item ~= item or item == huge or item == -huge then fail("JSON cannot encode a non-finite number") end
            return format("%.17g", item)
        end
        if kind ~= "table" then fail("JSON cannot encode " .. kind) end
        if depth > 64 then fail("JSON nesting limit reached") end
        if seen[item] then fail("JSON cannot encode cyclic tables") end
        seen[item] = true
        local numeric, count, maximum, keys = false, 0, 0, {}
        for key in pairs(item) do
            count = count + 1
            if progress and count%128==0 then progress() end
            if type(key) == "number" then
                if key < 1 or key ~= floor(key) or key == huge then fail("JSON array indices must be positive integers") end
                numeric = true; if key > maximum then maximum = key end
            elseif type(key) == "string" then keys[#keys+1] = key
            else fail("JSON object keys must be strings") end
        end
        local array = getmetatable(item) == array_mt or numeric
        local out = {}
        if array then
            if #keys > 0 or maximum ~= count then fail("JSON arrays must be dense and contain only integer keys") end
            for i = 1, maximum do out[i] = encode(rawget(item, i), depth+1) end
        else
            sort(keys)
            for i, key in ipairs(keys) do out[i] = quote(key,progress) .. (indent and ": " or ":") .. encode(rawget(item, key), depth+1) end
        end
        seen[item] = nil
        local open,close = array and "[" or "{",array and "]" or "}"
        if indent and #out > 0 then
            local pad = string.rep(" ",indent*depth)
            return open.."\n"..pad..concat(out,",\n"..pad).."\n"..string.rep(" ",indent*(depth-1))..close
        end
        return open..concat(out,",")..close
    end
    return encode(value, 1)
end
function json.encode(value) return encode_json(value) end
function json.pretty(value, indent)
    return encode_json(value,bounded_integer(indent == nil and 2 or indent,0,8))
end
function json.is_null(value) return rawequal(value,null) end
function json.is_array(value)
    if type(value) ~= "table" or rawequal(value,null) then return false end
    local ok,count = pcall(dense_length,value)
    return ok and (count > 0 or getmetatable(value) == array_mt) or false
end
local function codepoint(value)
    if value < 128 then return char(value) end
    if value < 2048 then return char(192+floor(value/64), 128+value%64) end
    if value < 65536 then return char(224+floor(value/4096), 128+floor(value/64)%64, 128+value%64) end
    return char(240+floor(value/262144), 128+floor(value/4096)%64, 128+floor(value/64)%64, 128+value%64)
end
local function decode_json(text,progress)
    if type(text) ~= "string" then fail("json.decode expects a string") end
    local i, length,checkpoint = 1, #text,513
    local function advance() if progress and i>=checkpoint then progress();checkpoint=i+512 end end
    local function invalid(message) fail("JSON decode at byte " .. i .. ": " .. message) end
    local function whitespace()
        while i <= length do
            advance()
            local b = byte(text, i)
            if b ~= 32 and b ~= 9 and b ~= 10 and b ~= 13 then break end
            i = i + 1
        end
    end
    local function hex4()
        local digits = sub(text, i, i+3)
        if #digits ~= 4 or digits:find("[^0-9a-fA-F]") then invalid("invalid Unicode escape") end
        i = i + 4; return tonumber(digits, 16)
    end
    local function string_value()
        i = i + 1
        local out, start = {}, i
        while i <= length do
            advance()
            local b = byte(text, i)
            if b == 34 then out[#out+1] = sub(text, start, i-1); i = i + 1; return concat(out) end
            if b < 32 then invalid("unescaped control character") end
            if b == 92 then
                out[#out+1] = sub(text, start, i-1); i = i + 1
                local escape = sub(text, i, i); i = i + 1
                local replacements = { ['"']='"', ['\\']='\\', ['/']='/', b='\b', f='\f', n='\n', r='\r', t='\t' }
                if escape == "u" then
                    local value = hex4()
                    if value >= 55296 and value <= 56319 then
                        if sub(text, i, i+1) ~= "\\u" then invalid("missing low surrogate") end
                        i = i + 2; local low = hex4()
                        if low < 56320 or low > 57343 then invalid("invalid low surrogate") end
                        value = 65536 + (value-55296)*1024 + low-56320
                    elseif value >= 56320 and value <= 57343 then invalid("unexpected low surrogate") end
                    out[#out+1] = codepoint(value)
                elseif replacements[escape] then out[#out+1] = replacements[escape]
                else invalid("invalid string escape") end
                start = i
            else i = i + utf8_width(text, i) end
        end
        invalid("unterminated string")
    end
    local function digit() local b=byte(text,i);return b and b>=48 and b<=57 end
    local function number_value()
        local start = i
        if sub(text,i,i)=="-" then i=i+1 end
        if not digit() then invalid("expected number") end
        if sub(text,i,i)=="0" then i=i+1;if digit() then invalid("leading zero") end
        else repeat i=i+1;advance() until not digit() end
        if sub(text,i,i)=="." then i=i+1;if not digit() then invalid("missing fractional digits") end;repeat i=i+1;advance() until not digit() end
        local e=sub(text,i,i)
        if e=="e" or e=="E" then
            i=i+1;local sign=sub(text,i,i);if sign=="+" or sign=="-" then i=i+1 end
            if not digit() then invalid("missing exponent digits") end
            repeat i=i+1;advance() until not digit()
        end
        local value=tonumber(sub(text,start,i-1))
        if not value or value==huge or value==-huge then invalid("number outside finite range") end
        return value
    end
    local parse
    parse = function(depth)
        advance();whitespace();local c=sub(text,i,i)
        if depth>64 and (c=='[' or c=='{') then invalid("nesting limit reached") end
        if c=='"' then return string_value() end
        if c=='-' or digit() then return number_value() end
        for literal, value in pairs({["true"]=true,["false"]=false,["null"]=null}) do
            if sub(text,i,i+#literal-1)==literal then i=i+#literal;return value end
        end
        if c~='[' and c~='{' then invalid("expected value") end
        local array=c=='[';local result=array and json.array() or {};local keys={}
        local close=array and ']' or '}';i=i+1;whitespace()
        if sub(text,i,i)==close then i=i+1;return result end
        local index=1
        while true do
            whitespace();local key=index
            if not array then
                if sub(text,i,i)~='"' then invalid("expected object key") end
                key=string_value();whitespace()
                if keys[key] then invalid("duplicate object key") end;keys[key]=true
                if sub(text,i,i)~=':' then invalid("expected colon") end;i=i+1
            end
            result[key]=parse(depth+1);index=index+1;whitespace()
            local next_character=sub(text,i,i);i=i+1
            if next_character==close then return result end
            if next_character~=',' then invalid("expected comma or closing bracket") end
        end
    end
    local result=parse(1);whitespace()
    if i<=length then invalid("trailing characters") end
    return result
end
function json.decode(text) return decode_json(text) end
if type(__catfood_storage)=="function" then
    local yield=task.wait
    local function progress() yield(0) end
    __catfood_workspace_codec={encode=function(value) return encode_json(value,nil,progress) end,
                              decode=function(value) return decode_json(value,progress) end}
end
function json.try_decode(value)
    local ok,result = pcall(json.decode,value)
    if ok then return result,nil end
    return nil,result
end
function json.clone(value) return json.decode(json.encode(value)) end

local query_container = mc.container
function mc.container()
    local result = query_container()
    if result then result.slots = json.array(result.slots) end
    return result
end

local query_effects = mc.effects
function mc.effects()
    local result = query_effects()
    return result and json.array(result) or nil
end
function mc.effect(id)
    if not number.is_integer(id) or id < 0 or id > 2147483647 then fail("effect ID must be an integer from 0 to 2147483647") end
    local effects = mc.effects()
    if effects then for _,effect in ipairs(effects) do if effect.id == id then return effect end end end
    return nil
end

local query_players = mc.players
function mc.players(distance)
    local result = query_players(distance)
    return result and json.array(result) or nil
end
function mc.nearest_player(distance)
    local result = mc.players(distance)
    return result and result[1] or nil
end

local query_screen, screen_array = mc.screen, json.array
function mc.screen(include_buttons)
    local result = query_screen(include_buttons)
    if result and result.buttons then result.buttons = screen_array(result.buttons) end
    return result
end

local query_mobs = mc.mobs
function mc.mobs(distance)
    local result = query_mobs(distance)
    return result and json.array(result) or nil
end
function mc.nearest_mob(distance)
    local result = mc.mobs(distance)
    return result and result[1] or nil
end

function mc.eye_position()
    local position = mc.position()
    if not position then return nil end
    local height = mc.eye_height()
    if height == nil then return nil end
    return {x=position.x, y=position.y+height, z=position.z}
end
function mc.block_position()
    local position = mc.position()
    if not position then return nil end
    return {x=floor(position.x), y=floor(position.y), z=floor(position.z)}
end
function mc.look_direction()
    local rotation = mc.rotation()
    if not rotation then return nil end
    local yaw, pitch = math.rad(rotation.yaw), math.rad(rotation.pitch)
    local horizontal = math.cos(pitch)
    return {x=-math.sin(yaw)*horizontal, y=-math.sin(pitch), z=math.cos(yaw)*horizontal}
end
function mc.inventory()
    local snapshot=mc.inventory_snapshot()
    return snapshot and snapshot.inventory or nil
end

if catfood then
    local function watch_snapshot(read, callback, interval)
        if type(callback)~="function" then fail("expected a change callback") end
        local previous,observed=nil,false
        if interval==nil then interval=0.1 end
        return catfood.every(interval,function()
            local current=read()
            local encoded=json.encode(current)
            if not observed or encoded~=previous then
                local before=observed and previous~="null" and json.decode(previous) or nil
                observed,previous=true,encoded
                callback(current,before)
            end
        end)
    end
    function catfood.on_screen_change(callback,interval) return watch_snapshot(mc.screen,callback,interval) end
    function catfood.on_container_change(callback,interval)
        if interval==nil then interval=0.25 end
        return watch_snapshot(mc.container,callback,interval)
    end
end

for _,name in ipairs({"item_nbt","container_nbt"}) do
    local read_nbt,decode=mc[name],json.decode
    if read_nbt then
        mc[name]=function(...)
            local serialized=read_nbt(...)
            if serialized then return decode(serialized) end
            return nil
        end
    end
end

if mc.inventory_snapshot then
    local query=mc.inventory_snapshot
    function mc.inventory_snapshot()
        local result=query()
        if result then result.inventory=json.array(result.inventory); result.armor=json.array(result.armor) end
        return result
    end
end

if mc.blocks then
    local query,as_array=mc.blocks,json.array
    function mc.blocks(positions,include_properties)
        local result=query(positions,include_properties)
        if result then return as_array(result) end
        return nil
    end
end

if mc.project then
    local query=mc.project
    function mc.project(objects,kind)
        local result=query(objects,kind)
        if result then
            if result.points then result.points=json.array(result.points) end
            if result.boxes then result.boxes=json.array(result.boxes) end
        end
        return result
    end
end

if mc.block_entity then
    local query,decode=mc.block_entity,json.decode
    function mc.block_entity(...)
        local result=query(...)
        if result and result.nbt then result.nbt=decode(result.nbt) end
        return result
    end
end

if mc.block_entities then
    local query=mc.block_entities
    function mc.block_entities(distance)
        local result=query(distance)
        if result then return json.array(result) end
        return nil
    end
end
