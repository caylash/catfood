-- Native transports are private; all waiting yields through the owned task scheduler.
local backend=__catfood_network
__catfood_network=nil
if not backend then return end
local kind,raise,raw,pairs,next=type,error,rawget,pairs,next
local wait,packcall=task.wait,pcall
local concat,sub,floor,min=table.concat,string.sub,math.floor,math.min
local array=json.array
local LIMIT=1048576
local function integer(value,low,high,label)
    if kind(value)~="number" or not(value>=low and value<=high) or value~=floor(value) then raise(label.." must be an integer from "..low.." to "..high,3) end
    return value
end
local function await(id,error_message)
    if not id then return nil,error_message end
    while true do
        local done,result,problem=backend.poll(id)
        if done then return result,problem end
        wait(0.01)
    end
end
http={}
function http.request(options)
    local url=kind(options)=="table" and raw(options,"url")
    local result,problem=await(backend.request(options))
    if result then
        result.url=url
        for _,value in pairs(result.headers) do if kind(value)=="table" then array(value) end end
    end
    return result,problem
end
local function request_options(url,method,body,options)
    if kind(url)~="string" then raise("URL must be a string",3) end
    if options~=nil and kind(options)~="table" then raise("HTTP options must be a table",3) end
    local result={}
    for key,value in next,options or {} do
        if key=="url" or key=="method" or key=="body" then raise("URL, method and body belong in the explicit arguments",3) end
        result[key]=value
    end
    result.url,result.method,result.body=url,method,body
    return result
end
function http.get(url,options) return http.request(request_options(url,"GET",nil,options)) end
function http.post(url,body,options)
    if kind(body)~="string" then raise("HTTP body must be a string; encode JSON explicitly",2) end
    return http.request(request_options(url,"POST",body,options))
end

socket={}
local handles=setmetatable({},{__mode="k"})
local tcp,udp={},{}
local tcp_meta={__index=tcp,__metatable="TCP socket"}
local udp_meta={__index=udp,__metatable="UDP socket"}
local function handle(self,expected)
    local record=handles[self]
    if not record or expected~=nil and record.udp~=expected then raise("socket type or owner is invalid",3) end
    return record.native
end
local function wrap(native,datagram)
    local result=setmetatable({},datagram and udp_meta or tcp_meta)
    handles[result]={native=native,udp=datagram}
    return result
end
function socket.tcp(family)
    local native,problem=backend.socket(false,family)
    if not native then return nil,problem end
    return wrap(native,false)
end
function socket.udp(family)
    local native,problem=backend.socket(true,family)
    if not native then return nil,problem end
    return wrap(native,true)
end
local function guarded(native,direction,callback)
    local claimed,problem=backend.claim(native,direction)
    if not claimed then return nil,problem end
    local ok,a,b,c=packcall(callback)
    backend.unclaim(native,direction)
    if not ok then raise(a,0) end
    return a,b,c
end
local function endpoint(host,port,binding)
    if kind(host)~="string" then raise("host must be a string",3) end
    if not binding and host=="*" then raise("wildcard host is only valid for bind",3) end
    integer(port,binding and 0 or 1,65535,"port")
end
local function resolve(self,datagram,host,port,mode)
    endpoint(host,port,mode==1)
    local native=handle(self,datagram)
    return guarded(native,mode==2 and 1 or 2,function() return await(backend.resolve(native,host,port,mode)) end)
end
function tcp:connect(host,port) return resolve(self,false,host,port,0) end
function tcp:bind(host,port) return resolve(self,false,host,port,1) end
function udp:setsockname(host,port) return resolve(self,true,host,port,1) end
function udp:setpeername(host,port) return resolve(self,true,host,port,0) end
local function timeout(self,seconds)
    local native=handle(self)
    if kind(seconds)~="number" or not(seconds>=0 and seconds<=60) then raise("timeout must be from 0 to 60 seconds",2) end
    local result,problem=backend.timeout(native,seconds)
    if result==nil then return nil,problem end
    return 1
end
local function gettimeout(self) return backend.timeout(handle(self)) end
local function close(self) return backend.close(handle(self)) end
local function getsockname(self) return backend.name(handle(self),false) end
local function getpeername(self) return backend.name(handle(self),true) end
tcp.settimeout,udp.settimeout=timeout,timeout
tcp.gettimeout,udp.gettimeout=gettimeout,gettimeout
tcp.close,udp.close=close,close
tcp.getsockname,udp.getsockname=getsockname,getsockname
tcp.getpeername,udp.getpeername=getpeername,getpeername
function tcp:listen(backlog)
    return backend.listen(handle(self,false),integer(backlog==nil and 16 or backlog,1,128,"backlog"))
end
function tcp:accept()
    local native=handle(self,false)
    return guarded(native,0,function()
        local deadline=backend.clock()+backend.timeout(native)
        while true do
            local accepted,problem=backend.accept(native)
            if accepted then return wrap(accepted,false) end
            if problem~="again" then return nil,problem end
            if backend.clock()>=deadline then return nil,"timeout" end
            wait(0.01)
        end
    end)
end
function tcp:shutdown(direction)
    if direction==nil then direction="both" end
    local modes={receive=0,send=1,both=2}
    if not modes[direction] then raise("shutdown direction must be receive, send or both",2) end
    return backend.shutdown(handle(self,false),modes[direction])
end
function tcp:send(data,first,last)
    if kind(data)~="string" or #data>LIMIT then raise("send expects a string of at most 1 MiB",2) end
    first=integer(first==nil and 1 or first,1,#data+1,"first")
    last=integer(last==nil and #data or last,first-1,#data,"last")
    local native=handle(self,false)
    local result,problem,partial=guarded(native,1,function()
        local timeout=backend.timeout(native)
        local deadline=backend.clock()+timeout
        local position=first
        while position<=last do
            local sent,problem=backend.write(native,data,position,last)
            if sent then
                if sent<position then return nil,"closed",position-1 end
                position=sent+1
                if position<=last and timeout>0 and backend.clock()>=deadline then return nil,"timeout",position-1 end
            elseif problem~="again" then return nil,problem,position-1
            elseif backend.clock()>=deadline then return nil,"timeout",position-1
            else wait(0.01) end
        end
        return last
    end)
    if result==nil then return nil,problem,partial or first-1 end
    return result
end
function tcp:receive(pattern)
    pattern=pattern==nil and "*l" or pattern
    if pattern~="*l" and pattern~="*a" then integer(pattern,0,LIMIT,"receive size") end
    local native=handle(self,false)
    local result,problem,partial=guarded(native,0,function()
        local timeout=backend.timeout(native)
        local deadline=backend.clock()+timeout
        local chunks,total={},0
        if pattern==0 then return "" end
        while true do
            local room=kind(pattern)=="number" and pattern-total or LIMIT-total+1
            local data,complete=backend.read(native,min(16384,room),pattern=="*l")
            if data then
                if total+#data>LIMIT then chunks[#chunks+1]=sub(data,1,LIMIT-total);return nil,"message too long",concat(chunks) end
                chunks[#chunks+1]=data;total=total+#data
                if pattern=="*l" and complete then
                    local line=concat(chunks);if sub(line,-1)=="\r" then line=sub(line,1,-2) end;return line
                end
                if kind(pattern)=="number" and total==pattern then return concat(chunks) end
                if timeout>0 and backend.clock()>=deadline then return nil,"timeout",concat(chunks) end
            elseif complete~="again" then
                if complete=="closed" and pattern=="*a" then return concat(chunks) end
                return nil,complete,concat(chunks)
            elseif backend.clock()>=deadline then return nil,"timeout",concat(chunks)
            else wait(0.01) end
        end
    end)
    if result==nil then return nil,problem,partial or "" end
    return result
end
local function udp_send(self,data,host,port)
    if kind(data)~="string" or #data>65507 then raise("UDP data must be a string of at most 65507 bytes",3) end
    local native=handle(self,true)
    if host~=nil then endpoint(host,port,false) end
    return guarded(native,1,function()
        local deadline=backend.clock()+backend.timeout(native)
        local address
        if host then
            local problem;address,problem=await(backend.resolve(native,host,port,2))
            if not address then return nil,problem end
        end
        while true do
            local sent,problem=backend.write(native,data,1,#data,address,port)
            if sent then return sent end
            if problem~="again" then return nil,problem end
            if backend.clock()>=deadline then return nil,"timeout" end
            wait(0.01)
        end
    end)
end
function udp:send(data) return udp_send(self,data) end
function udp:sendto(data,host,port) return udp_send(self,data,host,port) end
local function udp_receive(self,size,from)
    size=integer(size==nil and 8192 or size,1,65535,"datagram size")
    local native=handle(self,true)
    return guarded(native,0,function()
        local deadline=backend.clock()+backend.timeout(native)
        while true do
            local data,problem,ip,port=backend.read(native,size,false)
            if data then if from then return data,ip,port else return data end end
            if problem~="again" then return nil,problem end
            if backend.clock()>=deadline then return nil,"timeout" end
            wait(0.01)
        end
    end)
end
function udp:receive(size) return udp_receive(self,size,false) end
function udp:receivefrom(size) return udp_receive(self,size,true) end
function socket.select(readers,writers,seconds)
    readers=readers==nil and {} or readers
    writers=writers==nil and {} or writers
    if kind(readers)~="table" or kind(writers)~="table" then raise("select expects socket arrays",2) end
    seconds=seconds==nil and 5 or seconds
    if kind(seconds)~="number" or not(seconds>=0 and seconds<=60) then raise("select timeout must be from 0 to 60 seconds",2) end
    local function inputs(list)
        local count=0;for key in next,list do count=count+1;if kind(key)~="number" or key<1 or key>#list or key~=floor(key) then raise("select expects dense socket arrays",3) end end
        if count~=#list or count>8 then raise("select supports at most 8 sockets per array",3) end
        local result,objects={},{};for i,value in ipairs(list) do result[i]=handle(value);objects[i]=value end;return result,objects
    end
    local read_handles,read_objects=inputs(readers)
    local write_handles,write_objects=inputs(writers)
    local deadline=backend.clock()+seconds
    while true do
        local readable,writable=array({}),array({})
        for i,native in ipairs(read_handles) do local ready,problem=backend.ready(native,false);if ready==nil then return nil,problem end;if ready then readable[#readable+1]=read_objects[i] end end
        for i,native in ipairs(write_handles) do local ready,problem=backend.ready(native,true);if ready==nil then return nil,problem end;if ready then writable[#writable+1]=write_objects[i] end end
        if #readable+#writable>0 then return readable,writable end
        if backend.clock()>=deadline then return readable,writable,"timeout" end
        wait(0.01)
    end
end
local http_module,socket_module=http,socket
function require(name)
    if name=="http" then return http_module end
    if name=="socket" then return socket_module end
    raise("only built-in runtime modules can be required",2)
end
