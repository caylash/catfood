local storage=__catfood_storage
__catfood_storage=nil
local codec=__catfood_workspace_codec
__catfood_workspace_codec=nil
local encode,decode=codec.encode,codec.decode
local wait=task.wait
local raw,next,kind,raise=rawget,next,type,error
local function call(private,op,path,value)
    if kind(path)~="string" then raise("path must be a string",3) end
    return storage(private,op,path,value)
end
fs={}
for name,op in pairs({readfile="read",writefile="write",appendfile="append",listfiles="list",createfolder="mkdir",isfile="isfile",isfolder="isfolder",delfile="delete",delfolder="rmdir",rename="rename",copyfile="copy",stat="stat"}) do
    local operation=op
    fs[name]=function(path,value)
        local result,problem=call(false,operation,path,value)
        if operation=="list" and result then table.sort(result);json.array(result) end
        return result,problem
    end
end
local values,profile,dirty,revision={},"default",false,0
local changed="configuration changed during processing; retry the operation"
local function key(value)
    if kind(value)~="string" or #value==0 or #value>128 then raise("config key must contain 1 to 128 UTF-8 bytes",3) end
    encode(value)
    return value
end
local function filename(name) return name..".json" end
local function document(data)
    local keys={};for name in next,data do keys[#keys+1]=name end;table.sort(keys)
    local entries,total={},2
    for _,name in ipairs(keys) do local entry=encode(name)..":"..data[name];total=total+#entry+(#entries>0 and 1 or 0);if total>65536 then raise("config exceeds 64 KiB",3) end;entries[#entries+1]=entry; if #entries%16==0 then wait(0) end end
    return "{"..table.concat(entries,",").."}"
end
local function load(name)
    local bytes,problem=call(true,"read",filename(name))
    if not bytes then if problem=="not found" then return {} end;return nil,problem end
    if #bytes>65536 then return nil,"config exceeds 64 KiB" end
    local ok,data=pcall(decode,bytes)
    if not ok or kind(data)~="table" or data==json.null or bytes:match("^%s*(.)")~="{" then return nil,"config must be a JSON object" end
    local result={}
    local valid,why=pcall(function() local count=0;for name,value in next,data do key(name);result[name]=encode(value);count=count+1;if count%4==0 then wait(0) end end;document(result) end)
    if not valid then return nil,tostring(why) end
    return result
end
config={}
function config.get(name,default)
    local value=raw(values,key(name))
    if value==nil then return default end
    return decode(value)
end
function config.has(name) return raw(values,key(name))~=nil end
function config.set(name,value)
    key(name)
    if value==nil then raise("use config.remove to remove a key",2) end
    if kind(value)=="string" and #value>65536 then raise("config exceeds 64 KiB",2) end
    local before=revision
    local candidate={};for k,v in next,values do candidate[k]=v end
    local encoded=encode(value);candidate[name]=encoded
    document(candidate)
    if revision~=before then return nil,changed end
    if values[name]~=encoded then values=candidate;dirty=true;revision=revision+1 end
    return true
end
function config.remove(name) name=key(name);if values[name]==nil then return false end;local candidate={};for k,v in next,values do if k~=name then candidate[k]=v end end;values=candidate;dirty=true;revision=revision+1;return true end
function config.keys() local result={};for name in next,values do result[#result+1]=name end;table.sort(result);return json.array(result) end
function config.reset() if next(values) then values={};dirty=true;revision=revision+1 end;return true end
function config.save()
    local before=revision
    local content=document(values)
    if revision~=before then return nil,changed end
    local result,problem=call(true,"write",filename(profile),content)
    if result then dirty=false;revision=revision+1 end
    return result,problem
end
function config.load()
    local before=revision
    local result,problem=load(profile)
    if not result then return nil,problem end
    if revision~=before then return nil,changed end
    values,dirty=result,false;revision=revision+1;return true
end
function config.currentProfile() return profile end
function config.useProfile(name)
    if kind(name)~="string" or #name>64 or not name:match("^[%w_-]+$") then raise("profile must contain 1 to 64 ASCII letters, digits, underscores or hyphens",2) end
    name=name:lower()
    if name==profile then return true end
    if dirty then return nil,"save or reload unsaved settings before changing profiles" end
    local before=revision
    local result,problem=load(name)
    if not result then return nil,problem end
    if revision~=before then return nil,changed end
    values,profile,dirty=result,name,false;revision=revision+1;return true
end
function config.listProfiles()
    local files,problem=call(true,"list","")
    if not files then return nil,problem end
    local result={"default"}
    for _,file in ipairs(files) do local name=file:match("^([%w_-]+)%.json$");if name and #name<=64 and name==name:lower() and name~="default" then result[#result+1]=name end end
    table.sort(result);return json.array(result)
end
local filesystem_module,config_module,previous_require=fs,config,require
function require(name)
    if name=="fs" then return filesystem_module end
    if name=="config" then return config_module end
    return previous_require(name)
end
local game_font=__catfood_font
__catfood_font=nil
local measure=mc.measure_text
local function text_width(width)
    if kind(width)~="number" or width~=math.floor(width) or not(width>=0 and width<=32768) then raise("text width must be an integer from 0 to 32768",3) end
end
local function text_input(value,width,size)
    text_width(width)
    measure(value,size)
end
function mc.truncate_text(value,width,size)
    if kind(size)=="table" and rawget(size,"font")=="minecraft" then text_width(width);return game_font.truncate(value,width,size) end
    text_input(value,width,size)
    if measure(value,size)<=width then return value end
    local ellipsis=utf8.char(0x2026)
    if measure(ellipsis,size)>width then return "" end
    local result=""
    for _,code in utf8.codes(value) do local candidate=result..utf8.char(code);if measure(candidate..ellipsis,size)>width then break end;result=candidate end
    return result..ellipsis
end
function mc.wrap_text(value,width,size)
    if kind(size)=="table" and rawget(size,"font")=="minecraft" then text_width(width);return json.array(game_font.wrap(value,width,size)) end
    if kind(value)~="string" or #value>1024 or not utf8.len(value) or utf8.len(value)>256 then raise("wrap text must contain at most 256 Unicode characters",2) end
    text_input("",width,size)
    local lines,line={},""
    for _,code in utf8.codes(value) do
        if code==10 then lines[#lines+1]=line;line=""
        else
            local character=utf8.char(code)
            if line~="" and measure(line..character,size)>width then lines[#lines+1]=line;line="" end
            line=line..character
        end
    end
    lines[#lines+1]=line;return json.array(lines)
end
