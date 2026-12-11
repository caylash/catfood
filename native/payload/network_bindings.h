/* Included after run_context and the scheduler-facing helpers are declared. */
typedef struct network_socket_handle { net_state* state;unsigned id; } network_socket_handle;
#define NETWORK_SOCKET_META "Catfood network socket"
static net_state* network_context(lua_State* L){
    run_context* ctx=context(L);if(!ctx->network){ctx->network=net_create();if(!ctx->network)luaL_error(L,"could not initialize networking");}return ctx->network;
}
static unsigned network_owner(lua_State* L){
    run_context* ctx=context(L);
    if(!ctx->managed||ctx->active_task<0||ctx->tasks[ctx->active_task].thread!=L||!lua_isyieldable(L))luaL_error(L,"network I/O requires managed Execute in the main task or task.spawn");
    if(stopped(ctx))luaL_error(L,"script unloaded");return ctx->tasks[ctx->active_task].token;
}
static int network_error(lua_State* L,const char* error){lua_pushnil(L);lua_pushstring(L,error?error:"network operation failed");return 2;}
static network_socket_handle* network_handle(lua_State* L){
    network_socket_handle* handle=(network_socket_handle*)luaL_checkudata(L,1,NETWORK_SOCKET_META);
    if(handle->state!=context(L)->network)luaL_error(L,"socket belongs to another run");return handle;
}
static int network_gc(lua_State* L){network_socket_handle* handle=(network_socket_handle*)luaL_checkudata(L,1,NETWORK_SOCKET_META);if(handle->state&&handle->id)net_socket_close(handle->state,handle->id);handle->id=0;return 0;}
static int network_close(lua_State* L){network_socket_handle* handle=network_handle(L);if(handle->id)net_socket_close(handle->state,handle->id);handle->id=0;lua_pushinteger(L,1);return 1;}
static network_socket_handle* network_new_handle(lua_State* L){
    network_socket_handle* handle=(network_socket_handle*)lua_newuserdata(L,sizeof(*handle));handle->state=NULL;handle->id=0;luaL_getmetatable(L,NETWORK_SOCKET_META);lua_setmetatable(L,-2);return handle;
}
static int network_socket(lua_State* L){
    luaL_checktype(L,1,LUA_TBOOLEAN);int udp=lua_toboolean(L,1);const char* family=luaL_optstring(L,2,"inet");
    int af=!strcmp(family,"inet")?AF_INET:!strcmp(family,"inet6")?AF_INET6:0;
    if(!af||!lua_isnoneornil(L,2)&&lua_objlen(L,2)!=strlen(family))return luaL_error(L,"socket family must be inet or inet6");
    net_state* state=network_context(L);network_socket_handle* handle=network_new_handle(L);const char* error=NULL;
    unsigned id=net_socket_new(state,udp,af,&error);if(!id)return network_error(L,error);handle->state=state;handle->id=id;return 1;
}
static int network_timeout(lua_State* L){
    network_socket_handle* handle=network_handle(L);int milliseconds=-1;
    if(!lua_isnoneornil(L,2)){luaL_checktype(L,2,LUA_TNUMBER);lua_Number seconds=lua_tonumber(L,2);if(!(seconds>=0&&seconds<=60))return luaL_error(L,"socket timeout must be from 0 to 60 seconds");milliseconds=(int)ceil(seconds*1000);}
    const char* error=NULL;int result=net_socket_timeout(handle->state,handle->id,milliseconds,&error);if(result<0)return network_error(L,error);lua_pushnumber(L,result/1000.0);return 1;
}
static int network_claim(lua_State* L){
    network_socket_handle* handle=network_handle(L);unsigned owner=network_owner(L);int direction=(int)bounded_integer_argument(L,2,2,0);const char* error=NULL;
    if(!net_socket_claim(handle->state,handle->id,owner,direction,&error))return network_error(L,error);lua_pushboolean(L,1);return 1;
}
static int network_unclaim(lua_State* L){network_socket_handle* handle=network_handle(L);int direction=(int)bounded_integer_argument(L,2,2,0);run_context* ctx=context(L);if(ctx->active_task>=0)net_socket_unclaim(handle->state,handle->id,ctx->tasks[ctx->active_task].token,direction);return 0;}
static int network_clock(lua_State* L){network_owner(L);lua_pushnumber(L,GetTickCount64()/1000.0);return 1;}
static int network_resolve(lua_State* L){
    network_socket_handle* handle=network_handle(L);unsigned owner=network_owner(L);luaL_checktype(L,2,LUA_TSTRING);size_t length=0;const char* text=lua_tolstring(L,2,&length);
    if(!length||length>1024)return luaL_error(L,"host must contain 1 to 1024 UTF-8 bytes");
    for(size_t i=0;i<length;i++)if((unsigned char)text[i]<=32||(unsigned char)text[i]==127)return luaL_error(L,"host contains a control or whitespace character");
    wchar_t host[1025];int count=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,text,(int)length,host,1024);if(!count)return luaL_error(L,"host must be valid UTF-8");host[count]=0;
    unsigned port=(unsigned)bounded_integer_argument(L,3,65535,0),mode=(unsigned)bounded_integer_argument(L,4,2,0);
    if(!port&&mode!=1)return luaL_error(L,"remote port must be from 1 to 65535");
    const char* error=NULL;unsigned id=net_resolve_begin(handle->state,owner,handle->id,host,port,(int)mode,&error);if(!id)return network_error(L,error);lua_pushnumber(L,id);return 1;
}
static int network_write(lua_State* L){
    network_socket_handle* handle=network_handle(L);network_owner(L);luaL_checktype(L,2,LUA_TSTRING);size_t length=0;const char* data=lua_tolstring(L,2,&length);
    if(length>NET_BODY_LIMIT)return luaL_error(L,"socket send is limited to 1 MiB");
    int first=(int)bounded_integer_argument(L,3,(int)length+1,0),last=(int)bounded_integer_argument(L,4,(int)length,0);
    if(first<1||last<first-1)return luaL_error(L,"invalid send range");
    const char* ip=NULL;unsigned port=0;
    if(!lua_isnoneornil(L,5)){luaL_checktype(L,5,LUA_TSTRING);ip=lua_tostring(L,5);if(lua_objlen(L,5)!=strlen(ip)||strlen(ip)>=INET6_ADDRSTRLEN)return luaL_error(L,"invalid peer IP");port=(unsigned)bounded_integer_argument(L,6,65535,0);if(!port)return luaL_error(L,"invalid remote port");}
    const char* error=NULL;int result=net_socket_send(handle->state,handle->id,data+first-1,last-first+1,ip,port,&error);
    if(result==NET_AGAIN)return network_error(L,"again");if(result<0)return network_error(L,error);lua_pushinteger(L,first-1+result);return 1;
}
static int network_read(lua_State* L){
    network_socket_handle* handle=network_handle(L);network_owner(L);int capacity=(int)bounded_integer_argument(L,2,65535,0);luaL_checktype(L,3,LUA_TBOOLEAN);int line=lua_toboolean(L,3);
    char data[65536],peer[INET6_ADDRSTRLEN]={0};unsigned port=0;int complete=0;const char* error=NULL;
    int result=net_socket_read(handle->state,handle->id,data,capacity,line,&complete,peer,&port,&error);
    if(result==NET_AGAIN)return network_error(L,"again");if(result<0)return network_error(L,error);
    lua_pushlstring(L,data,(size_t)result);lua_pushboolean(L,complete);if(peer[0]){lua_pushstring(L,peer);lua_pushinteger(L,port);return 4;}return 2;
}
static int network_listen(lua_State* L){network_socket_handle* handle=network_handle(L);int backlog=(int)bounded_integer_argument(L,2,128,0);if(!backlog)return luaL_error(L,"backlog must be from 1 to 128");const char* error=NULL;if(!net_socket_listen(handle->state,handle->id,backlog,&error))return network_error(L,error);lua_pushinteger(L,1);return 1;}
static int network_accept(lua_State* L){
    network_socket_handle* parent=network_handle(L);network_owner(L);network_socket_handle* child=network_new_handle(L);const char* error=NULL;unsigned id=net_socket_accept(parent->state,parent->id,&error);
    if(!id)return network_error(L,error);child->state=parent->state;child->id=id;return 1;
}
static int network_name(lua_State* L){network_socket_handle* handle=network_handle(L);luaL_checktype(L,2,LUA_TBOOLEAN);char ip[INET6_ADDRSTRLEN];unsigned port=0;int family=0;const char* error=NULL;if(!net_socket_name(handle->state,handle->id,lua_toboolean(L,2),ip,&port,&family,&error))return network_error(L,error);lua_pushstring(L,ip);lua_pushinteger(L,port);lua_pushstring(L,family==AF_INET6?"inet6":"inet");return 3;}
static int network_shutdown(lua_State* L){network_socket_handle* handle=network_handle(L);int direction=(int)bounded_integer_argument(L,2,2,0);const char* error=NULL;if(!net_socket_shutdown(handle->state,handle->id,direction,&error))return network_error(L,error);lua_pushinteger(L,1);return 1;}
static int network_ready(lua_State* L){network_socket_handle* handle=network_handle(L);network_owner(L);luaL_checktype(L,2,LUA_TBOOLEAN);const char* error=NULL;int ready=net_socket_ready(handle->state,handle->id,lua_toboolean(L,2),&error);if(ready<0)return network_error(L,error);lua_pushboolean(L,ready);return 1;}
static void network_wide(lua_State* L,const wchar_t* value,size_t length){
    if(!length){lua_pushliteral(L,"");return;}
    int bytes=WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,value,(int)length,NULL,0,NULL,NULL);if(!bytes)luaL_error(L,"invalid Unicode response header");
    char* buffer=(char*)lua_newuserdata(L,(size_t)bytes);WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,value,(int)length,buffer,bytes,NULL,NULL);lua_pushlstring(L,buffer,(size_t)bytes);lua_remove(L,-2);
}
static void network_headers(lua_State* L,const wchar_t* headers){
    lua_newtable(L);if(!headers)return;
    const wchar_t* line=headers;while(*line&&*line!=L'\n')line++;if(*line)line++;
    unsigned count=0;
    while(*line&&*line!=L'\r'&&*line!=L'\n'){
        const wchar_t *end=line,*colon=NULL;while(*end&&*end!=L'\n'){if(*end==L':'&&!colon)colon=end;end++;}
        const wchar_t* stop=end;if(stop>line&&stop[-1]==L'\r')stop--;
        if(!colon||colon==line||colon-line>256||++count>128)luaL_error(L,"invalid or excessive response headers");
        char name[257];for(int i=0;i<colon-line;i++){wchar_t c=line[i];if(c<33||c>126)luaL_error(L,"invalid response header name");name[i]=(char)(c>=L'A'&&c<=L'Z'?c+32:c);}name[colon-line]=0;
        const wchar_t* value=colon+1;while(value<stop&&(*value==L' '||*value==L'\t'))value++;while(stop>value&&(stop[-1]==L' '||stop[-1]==L'\t'))stop--;
        lua_getfield(L,-1,name);
        if(lua_isnil(L,-1)){lua_pop(L,1);network_wide(L,value,(size_t)(stop-value));lua_setfield(L,-2,name);}
        else{
            if(lua_isstring(L,-1)){lua_createtable(L,2,0);lua_pushvalue(L,-2);lua_rawseti(L,-2,1);lua_remove(L,-2);}
            network_wide(L,value,(size_t)(stop-value));lua_rawseti(L,-2,(int)lua_objlen(L,-2)+1);lua_setfield(L,-2,name);
        }
        line=*end?end+1:end;
    }
}
static int network_push_response(lua_State* L){
    net_response* response=(net_response*)lua_touserdata(L,1);
    if(response->status){
        lua_createtable(L,0,5);lua_pushinteger(L,response->status);lua_setfield(L,-2,"status");
        network_wide(L,response->status_text,wcslen(response->status_text));lua_setfield(L,-2,"status_text");
        lua_pushlstring(L,response->body,response->length);lua_setfield(L,-2,"body");network_headers(L,response->headers);lua_setfield(L,-2,"headers");
        lua_pushboolean(L,response->status>=200&&response->status<300);lua_setfield(L,-2,"ok");
    }else if(response->body)lua_pushlstring(L,response->body,response->length);else lua_pushinteger(L,1);
    return 1;
}
static int network_poll(lua_State* L){
    network_owner(L);lua_Number value=luaL_checknumber(L,1);
    if(!(value>=1&&value<=4294967295.0)||value!=floor(value))return luaL_error(L,"invalid network operation");
    unsigned id=(unsigned)value;run_context* ctx=context(L);if(!ctx->network)return luaL_error(L,"network operation is unavailable");
    net_response response={0};const char* error=NULL;int done=net_job_poll(ctx->network,id,&response,&error);
    lua_pushboolean(L,done!=0);if(!done)return 1;
    if(done<0){lua_pushnil(L);lua_pushstring(L,error);net_job_drop(ctx->network,id);return 3;}
    lua_pushcfunction(L,network_push_response);lua_pushlightuserdata(L,&response);
    int failed=lua_pcall(L,1,1,0);net_job_drop(ctx->network,id);
    if(failed){lua_pushnil(L);lua_insert(L,-2);return 3;}
    return 2;
}
static int header_token(unsigned char c){return c>='a'&&c<='z'||c>='A'&&c<='Z'||c>='0'&&c<='9'||c&&strchr("!#$%&'*+-.^_`|~",c)!=NULL;}
static void append_request_header(lua_State* L,wchar_t* output,size_t* used,const char* key,size_t key_length,int value_index,unsigned* count){
    luaL_checktype(L,value_index,LUA_TSTRING);size_t length=0;const char* value=lua_tolstring(L,value_index,&length);
    if(++*count>64||length>8192||*used+key_length+length+4>NET_HEADER_LIMIT)luaL_error(L,"request headers too large");
    for(size_t i=0;i<key_length;i++)output[(*used)++]=(unsigned char)key[i];output[(*used)++]=L':';output[(*used)++]=L' ';
    for(size_t i=0;i<length;i++){unsigned char c=(unsigned char)value[i];if(c!=9&&(c<32||c>126))luaL_error(L,"request header values must be ASCII without CR/LF or NUL");output[(*used)++]=c;}
    output[(*used)++]=L'\r';output[(*used)++]=L'\n';output[*used]=0;
}
static int network_request(lua_State* L){
    network_owner(L);luaL_checktype(L,1,LUA_TTABLE);
    lua_pushnil(L);while(lua_next(L,1)){luaL_checktype(L,-2,LUA_TSTRING);const char* key=lua_tostring(L,-2);size_t length=lua_objlen(L,-2);if(length!=strlen(key)||(strcmp(key,"url")&&strcmp(key,"method")&&strcmp(key,"headers")&&strcmp(key,"body")&&strcmp(key,"timeout")))return luaL_error(L,"unknown HTTP request option");lua_pop(L,1);}
    lua_pushliteral(L,"url");lua_rawget(L,1);luaL_checktype(L,-1,LUA_TSTRING);size_t length=0;const char* url=lua_tolstring(L,-1,&length);
    if(!length||length>32768)return luaL_error(L,"URL is empty or too long");
    int secure=length>=8&&!_strnicmp(url,"https://",8),plain=length>=7&&!_strnicmp(url,"http://",7);
    if(!plain&&!secure)return luaL_error(L,"URL must start with http:// or https://");
    const char* authority=url+(secure?8:7);if(!*authority||*authority=='/'||*authority=='?'||*authority=='#')return luaL_error(L,"URL host is missing");
    for(size_t i=0;i<length;i++)if((unsigned char)url[i]<=32||(unsigned char)url[i]==127)return luaL_error(L,"URL contains a control or whitespace character");
    for(const char* p=authority;*p&&*p!='/'&&*p!='?'&&*p!='#';p++)if(*p=='@')return luaL_error(L,"URL credentials are not supported; use request headers");
    wchar_t wide_url[8193];int characters=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,url,(int)length,wide_url,8192);if(!characters)return luaL_error(L,"URL must be valid UTF-8 and at most 8192 UTF-16 units");wide_url[characters]=0;lua_pop(L,1);
    wchar_t method[17]=L"GET";
    lua_pushliteral(L,"method");lua_rawget(L,1);if(!lua_isnil(L,-1)){luaL_checktype(L,-1,LUA_TSTRING);const char* value=lua_tolstring(L,-1,&length);if(!length||length>16)return luaL_error(L,"invalid HTTP method");for(size_t i=0;i<length;i++){if(!header_token((unsigned char)value[i]))return luaL_error(L,"invalid HTTP method");method[i]=(unsigned char)value[i];}method[length]=0;}lua_pop(L,1);
    lua_pushliteral(L,"body");lua_rawget(L,1);const char* body=NULL;size_t body_length=0;if(!lua_isnil(L,-1)){luaL_checktype(L,-1,LUA_TSTRING);body=lua_tolstring(L,-1,&body_length);if(body_length>NET_BODY_LIMIT)return luaL_error(L,"request body exceeds 1 MiB");}
    lua_pushliteral(L,"timeout");lua_rawget(L,1);lua_Number timeout=10;if(!lua_isnil(L,-1)){luaL_checktype(L,-1,LUA_TNUMBER);timeout=lua_tonumber(L,-1);}if(!(timeout>=0.01&&timeout<=60))return luaL_error(L,"HTTP timeout must be from 0.01 to 60 seconds");lua_pop(L,1);
    wchar_t headers[NET_HEADER_LIMIT+1];headers[0]=0;size_t used=0;unsigned count=0;
    lua_pushliteral(L,"headers");lua_rawget(L,1);
    if(!lua_isnil(L,-1)){
        luaL_checktype(L,-1,LUA_TTABLE);int table=lua_gettop(L);lua_pushnil(L);
        while(lua_next(L,table)){
            luaL_checktype(L,-2,LUA_TSTRING);size_t key_length=0;const char* key=lua_tolstring(L,-2,&key_length);if(!key_length||key_length>256)return luaL_error(L,"invalid header name");
            char lower[257];for(size_t i=0;i<key_length;i++){unsigned char c=(unsigned char)key[i];if(!header_token(c))return luaL_error(L,"invalid header name");lower[i]=(char)(c>='A'&&c<='Z'?c+32:c);}lower[key_length]=0;
            if(!strcmp(lower,"host")||!strcmp(lower,"content-length")||!strcmp(lower,"transfer-encoding")||!strcmp(lower,"connection"))return luaL_error(L,"HTTP framing headers are managed by the transport");
            if(lua_istable(L,-1)){int values=lua_gettop(L);size_t items=dense_array_count(L,values,64,"header values");if(!items)return luaL_error(L,"header value array must not be empty");for(size_t i=0;i<items;i++){lua_rawgeti(L,values,(int)i+1);append_request_header(L,headers,&used,key,key_length,lua_gettop(L),&count);lua_pop(L,1);}}
            else append_request_header(L,headers,&used,key,key_length,lua_gettop(L),&count);
            lua_pop(L,1);
        }
    }
    net_state* state=network_context(L);const char* error=NULL;unsigned id=net_http_begin(state,network_owner(L),wide_url,method,headers,body,body_length,(unsigned)ceil(timeout*1000),&error);
    if(!id){if(error&&!strcmp(error,"invalid HTTP URL"))return luaL_error(L,"invalid HTTP URL");return network_error(L,error);}lua_pushnumber(L,id);return 1;
}
static const luaL_Reg network_functions[]={
    {"request",network_request},{"poll",network_poll},{"socket",network_socket},{"close",network_close},{"timeout",network_timeout},
    {"claim",network_claim},{"unclaim",network_unclaim},{"clock",network_clock},{"resolve",network_resolve},{"write",network_write},{"read",network_read},
    {"listen",network_listen},{"accept",network_accept},{"name",network_name},{"shutdown",network_shutdown},{"ready",network_ready},{NULL,NULL}
};
static void initialize_network(lua_State* L){
    luaL_newmetatable(L,NETWORK_SOCKET_META);lua_pushcfunction(L,network_gc);lua_setfield(L,-2,"__gc");lua_pushliteral(L,"socket");lua_setfield(L,-2,"__metatable");lua_pop(L,1);
    luaL_register(L,"__catfood_network",network_functions);lua_pop(L,1);
}
