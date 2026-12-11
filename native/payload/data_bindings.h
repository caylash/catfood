#include <bcrypt.h>
#define DATA_LIMIT (1024u*1024u)
static const char data_hex[]="0123456789abcdef";
typedef struct data_buffer {void* bytes;} data_buffer;
#define DATA_BUFFER_META "Catfood temporary codec buffer"
static int data_buffer_gc(lua_State* L){data_buffer* buffer=lua_touserdata(L,1);if(buffer->bytes){HeapFree(GetProcessHeap(),0,buffer->bytes);buffer->bytes=NULL;}return 0;}
static char* data_newbuffer(lua_State* L,size_t size){
    data_buffer* buffer=lua_newuserdata(L,sizeof(*buffer));buffer->bytes=NULL;luaL_getmetatable(L,DATA_BUFFER_META);lua_setmetatable(L,-2);
    buffer->bytes=HeapAlloc(GetProcessHeap(),0,size?size:1);if(!buffer->bytes)luaL_error(L,"could not allocate codec buffer");return buffer->bytes;
}
static const unsigned char* data_string(lua_State* L,int index,size_t* length,size_t limit){
    luaL_checktype(L,index,LUA_TSTRING);const unsigned char* value=(const unsigned char*)lua_tolstring(L,index,length);
    if(*length>limit)luaL_error(L,"data exceeds its size limit");return value;
}
static int data_flag(lua_State* L,int index){if(lua_isnoneornil(L,index))return 0;luaL_checktype(L,index,LUA_TBOOLEAN);return lua_toboolean(L,index);}
static int data_result(lua_State* L,char* bytes,size_t length){data_buffer* buffer=lua_touserdata(L,-1);lua_pushlstring(L,bytes,length);HeapFree(GetProcessHeap(),0,buffer->bytes);buffer->bytes=NULL;lua_remove(L,-2);return 1;}
static int data_nibble(unsigned char value){return value>='0'&&value<='9'?value-'0':value>='a'&&value<='f'?value-'a'+10:value>='A'&&value<='F'?value-'A'+10:-1;}
static int data_hex_encode(lua_State* L){
    size_t length;const unsigned char* value=data_string(L,1,&length,DATA_LIMIT);char* result=data_newbuffer(L,length*2);
    for(size_t i=0;i<length;i++){result[i*2]=data_hex[value[i]>>4];result[i*2+1]=data_hex[value[i]&15];}return data_result(L,result,length*2);
}
static int data_hex_decode(lua_State* L){
    size_t length;const unsigned char* value=data_string(L,1,&length,DATA_LIMIT*2);if(length%2)return luaL_error(L,"hex data must have an even length");
    for(size_t i=0;i<length;i++)if(data_nibble(value[i])<0)return luaL_error(L,"invalid hex data");
    char* result=data_newbuffer(L,length/2);for(size_t i=0;i<length;i+=2)result[i/2]=(char)(data_nibble(value[i])*16+data_nibble(value[i+1]));return data_result(L,result,length/2);
}
static int data_base64_encode(lua_State* L){
    size_t length;const unsigned char* value=data_string(L,1,&length,DATA_LIMIT);int safe=data_flag(L,2);
    const char* alphabet=safe?"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_":"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    size_t size=((length+2)/3)*4;char* result=data_newbuffer(L,size);size_t used=0;
    for(size_t i=0;i<length;i+=3){unsigned a=value[i],b=i+1<length?value[i+1]:0,c=i+2<length?value[i+2]:0;result[used++]=alphabet[a>>2];result[used++]=alphabet[((a&3)<<4)|(b>>4)];result[used++]=i+1<length?alphabet[((b&15)<<2)|(c>>6)]:'=';result[used++]=i+2<length?alphabet[c&63]:'=';}
    return data_result(L,result,size);
}
static int data_sextet(unsigned char c,int safe){return c>='A'&&c<='Z'?c-'A':c>='a'&&c<='z'?c-'a'+26:c>='0'&&c<='9'?c-'0'+52:c==(safe?'-':'+')?62:c==(safe?'_':'/')?63:-1;}
static int data_base64_decode(lua_State* L){
    size_t length;const unsigned char* value=data_string(L,1,&length,((DATA_LIMIT+2)/3)*4);int safe=data_flag(L,2);
    if(length%4)return luaL_error(L,"base64 data must include canonical padding");
    size_t padding=length&&value[length-1]=='='?1:0;if(length>1&&value[length-2]=='=')padding++;
    size_t size=length/4*3-padding;if(size>DATA_LIMIT)return luaL_error(L,"decoded data exceeds 1 MiB");
    for(size_t i=0;i<length;i+=4){
        int a=data_sextet(value[i],safe),b=data_sextet(value[i+1],safe),c=value[i+2]=='='?0:data_sextet(value[i+2],safe),d=value[i+3]=='='?0:data_sextet(value[i+3],safe);
        int tail=i+4==length;
        if(a<0||b<0||c<0||d<0||(!tail&&(value[i+2]=='='||value[i+3]=='='))||(value[i+2]=='='&&(value[i+3]!='='||(b&15)))||(value[i+3]=='='&&value[i+2]!='='&&(c&3)))return luaL_error(L,"invalid or noncanonical base64 data");
    }
    char* result=data_newbuffer(L,size);size_t used=0;
    for(size_t i=0;i<length;i+=4){int a=data_sextet(value[i],safe),b=data_sextet(value[i+1],safe),c=data_sextet(value[i+2],safe),d=data_sextet(value[i+3],safe);result[used++]=(char)((a<<2)|(b>>4));if(c>=0)result[used++]=(char)((b<<4)|(c>>2));if(d>=0)result[used++]=(char)((c<<6)|d);}
    return data_result(L,result,size);
}
static int data_unreserved(unsigned char c){return c>='A'&&c<='Z'||c>='a'&&c<='z'||c>='0'&&c<='9'||c=='-'||c=='.'||c=='_'||c=='~';}
static int data_url_encode(lua_State* L){
    size_t length;const unsigned char* value=data_string(L,1,&length,DATA_LIMIT);size_t size=0;for(size_t i=0;i<length;i++)size+=data_unreserved(value[i])?1:3;
    char* result=data_newbuffer(L,size);size_t used=0;const char* hex="0123456789ABCDEF";
    for(size_t i=0;i<length;i++){unsigned char c=value[i];if(data_unreserved(c))result[used++]=(char)c;else{result[used++]='%';result[used++]=hex[c>>4];result[used++]=hex[c&15];}}return data_result(L,result,size);
}
static int data_url_decode(lua_State* L){
    size_t length;const unsigned char* value=data_string(L,1,&length,DATA_LIMIT*3);size_t size=0;
    for(size_t i=0;i<length;i++,size++){if(value[i]=='%'){if(i+2>=length||data_nibble(value[i+1])<0||data_nibble(value[i+2])<0)return luaL_error(L,"invalid URL escape");i+=2;}if(size>=DATA_LIMIT)return luaL_error(L,"decoded data exceeds 1 MiB");}
    char* result=data_newbuffer(L,size);size_t used=0;
    for(size_t i=0;i<length;i++){if(value[i]=='%'){result[used++]=(char)(data_nibble(value[i+1])*16+data_nibble(value[i+2]));i+=2;}else result[used++]=(char)value[i];}return data_result(L,result,size);
}
static int data_digest(lua_State* L,int hmac){
    size_t algorithm_length,length,key_length=0;const unsigned char* algorithm=data_string(L,1,&algorithm_length,6);
    const wchar_t* name=algorithm_length==6&&!memcmp(algorithm,"sha256",6)?BCRYPT_SHA256_ALGORITHM:algorithm_length==6&&!memcmp(algorithm,"sha512",6)?BCRYPT_SHA512_ALGORITHM:!hmac&&algorithm_length==4&&!memcmp(algorithm,"sha1",4)?BCRYPT_SHA1_ALGORITHM:!hmac&&algorithm_length==3&&!memcmp(algorithm,"md5",3)?BCRYPT_MD5_ALGORITHM:NULL;
    if(!name)return luaL_error(L,hmac?"HMAC algorithm must be sha256 or sha512":"hash algorithm must be sha256, sha512, sha1 or md5");
    const unsigned char* key=hmac?data_string(L,2,&key_length,DATA_LIMIT):NULL;
    const unsigned char* value=data_string(L,hmac?3:2,&length,DATA_LIMIT);int raw=data_flag(L,hmac?4:3);
    BCRYPT_ALG_HANDLE provider=NULL;BCRYPT_HASH_HANDLE hash=NULL;unsigned char digest[64];DWORD object_size=0,digest_size=0,copied=0;unsigned char* object=NULL;
    NTSTATUS status=BCryptOpenAlgorithmProvider(&provider,name,NULL,hmac?BCRYPT_ALG_HANDLE_HMAC_FLAG:0);
    if(status>=0)status=BCryptGetProperty(provider,BCRYPT_OBJECT_LENGTH,(PUCHAR)&object_size,sizeof(object_size),&copied,0);
    if(status>=0)status=BCryptGetProperty(provider,BCRYPT_HASH_LENGTH,(PUCHAR)&digest_size,sizeof(digest_size),&copied,0);
    if(status>=0&&(object_size==0||object_size>65536||digest_size==0||digest_size>sizeof(digest)))status=(NTSTATUS)-1;
    if(status>=0){object=HeapAlloc(GetProcessHeap(),0,object_size);if(!object)status=(NTSTATUS)-1;}
    if(status>=0)status=BCryptCreateHash(provider,&hash,object,object_size,(PUCHAR)key,(ULONG)key_length,0);
    if(status>=0)status=BCryptHashData(hash,(PUCHAR)value,(ULONG)length,0);
    if(status>=0)status=BCryptFinishHash(hash,digest,digest_size,0);
    if(hash)BCryptDestroyHash(hash);if(object){SecureZeroMemory(object,object_size);HeapFree(GetProcessHeap(),0,object);}if(provider)BCryptCloseAlgorithmProvider(provider,0);
    if(status<0){lua_pushnil(L);lua_pushliteral(L,"Windows hashing provider unavailable");return 2;}
    if(raw)lua_pushlstring(L,(const char*)digest,digest_size);else{char hex[128];for(DWORD i=0;i<digest_size;i++){hex[i*2]=data_hex[digest[i]>>4];hex[i*2+1]=data_hex[digest[i]&15];}lua_pushlstring(L,hex,digest_size*2);}return 1;
}
static int data_hash(lua_State* L){return data_digest(L,0);}
static int data_hmac(lua_State* L){return data_digest(L,1);}
static int data_random(lua_State* L){
    luaL_checktype(L,1,LUA_TNUMBER);double requested=lua_tonumber(L,1);if(!(requested>=0&&requested<=65536)||requested!=floor(requested))return luaL_error(L,"random byte count must be an integer from 0 to 65536");
    size_t size=(size_t)requested;char* result=data_newbuffer(L,size);
    if(size&&BCryptGenRandom(NULL,(PUCHAR)result,(ULONG)size,BCRYPT_USE_SYSTEM_PREFERRED_RNG)<0){data_buffer* buffer=lua_touserdata(L,-1);HeapFree(GetProcessHeap(),0,buffer->bytes);buffer->bytes=NULL;lua_pop(L,1);lua_pushnil(L);lua_pushliteral(L,"Windows random provider unavailable");return 2;}return data_result(L,result,size);
}
static void initialize_data(lua_State* L){
    static const luaL_Reg functions[]={{"base64_encode",data_base64_encode},{"base64_decode",data_base64_decode},{"hex_encode",data_hex_encode},{"hex_decode",data_hex_decode},{"url_encode",data_url_encode},{"url_decode",data_url_decode},{"hash",data_hash},{"hmac",data_hmac},{"random_bytes",data_random},{NULL,NULL}};
    luaL_newmetatable(L,DATA_BUFFER_META);lua_pushcfunction(L,data_buffer_gc);lua_setfield(L,-2,"__gc");lua_pop(L,1);
    luaL_register(L,"data",functions);lua_pop(L,1);
}
