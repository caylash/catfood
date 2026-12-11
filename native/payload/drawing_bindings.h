#define DRAW_IMAGE_META "Catfood image"
typedef struct lua_draw_image { draw_image* image;run_context* owner; } lua_draw_image;
static int image_close(lua_State* L){lua_draw_image* image=luaL_checkudata(L,1,DRAW_IMAGE_META);drawing_image_release(image->image);image->image=NULL;return 0;}
static int image_index(lua_State* L){
    lua_draw_image* image=luaL_checkudata(L,1,DRAW_IMAGE_META);const char* key=luaL_checkstring(L,2);
    if(!strcmp(key,"close")){lua_pushcfunction(L,image_close);return 1;}
    if(image->image&&(!strcmp(key,"width")||!strcmp(key,"height"))){int width,height;drawing_image_size(image->image,&width,&height);lua_pushinteger(L,!strcmp(key,"width")?width:height);return 1;}return 0;
}
static int load_image(lua_State* L){
    run_context* ctx=context(L);if(!ctx->managed)return luaL_error(L,"images require managed Execute");luaL_checktype(L,1,LUA_TSTRING);size_t length=0;const char* bytes=lua_tolstring(L,1,&length);
    if(InterlockedCompareExchange(&ctx->image_count,0,0)>=8){lua_pushnil(L);lua_pushliteral(L,"image limit reached; close images and release their drawing frames");return 2;}
    lua_draw_image* image=lua_newuserdata(L,sizeof(*image));image->image=NULL;image->owner=ctx;luaL_getmetatable(L,DRAW_IMAGE_META);lua_setmetatable(L,-2);
    const char* error=NULL;image->image=drawing_image_load(bytes,length,&ctx->image_count,&error);if(!image->image){lua_pushnil(L);lua_pushstring(L,error);return 2;}return 1;
}
static int font_options(lua_State* L,int index,int command,int* size,int* shadow);
static void font_measure(lua_State* L,const wchar_t* text,int length,int size,int shadow,int* width,int* height);
static draw_image* font_image(lua_State* L,const wchar_t* text,int length,int size,int shadow,COLORREF color,int* width,int* height);
static void font_clear_cache(lua_State* L);
static int measure_text(lua_State* L){
    luaL_checktype(L,1,LUA_TSTRING);size_t length=0;const char* bytes=lua_tolstring(L,1,&length);wchar_t text[256];
    if(length>1024||memchr(bytes,0,length)||memchr(bytes,'\n',length)||memchr(bytes,'\r',length))return luaL_error(L,"text must be one line of at most 256 UTF-16 units");
    int characters=length?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,bytes,(int)length,text,256):0;if(length&&!characters)return luaL_error(L,"text must be valid UTF-8 of at most 256 UTF-16 units");
    int size=0,shadow=0,game=font_options(L,2,0,&size,&shadow),width,height;
    if(game)font_measure(L,text,characters,size,shadow,&width,&height);else if(!drawing_measure(text,characters,size,&width,&height))return luaL_error(L,"text measurement unavailable");lua_pushinteger(L,width);lua_pushinteger(L,height);return 2;
}
static void initialize_drawing(lua_State* L){luaL_newmetatable(L,DRAW_IMAGE_META);lua_pushcfunction(L,image_close);lua_setfield(L,-2,"__gc");lua_pushcfunction(L,image_index);lua_setfield(L,-2,"__index");lua_pushliteral(L,"image");lua_setfield(L,-2,"__metatable");lua_pop(L,1);}
static void draw_rawfield(lua_State* L,const char* field){lua_pushstring(L,field);lua_rawget(L,-2);}
static double draw_number(lua_State* L,const char* field,double fallback,double low,double high){draw_rawfield(L,field);double value=lua_isnil(L,-1)?fallback:luaL_checknumber(L,-1);lua_pop(L,1);if(!(value>=low&&value<=high))luaL_error(L,"drawing %s is out of range",field);return value;}
static COLORREF draw_color(lua_State* L,const char* field,COLORREF fallback){
    draw_rawfield(L,field);if(lua_isnil(L,-1)){lua_pop(L,1);return fallback;}luaL_checktype(L,-1,LUA_TSTRING);size_t length=0;const char* color=lua_tolstring(L,-1,&length);if(length!=7||color[0]!='#')luaL_error(L,"drawing color must be #RRGGBB");
    unsigned rgb=0;for(int digit=1;digit<7;digit++){int c=color[digit],n=c>='0'&&c<='9'?c-'0':c>='a'&&c<='f'?c-'a'+10:c>='A'&&c<='F'?c-'A'+10:-1;if(n<0)luaL_error(L,"drawing color must be #RRGGBB");rgb=rgb*16+n;}lua_pop(L,1);return RGB((rgb>>16)&255,(rgb>>8)&255,rgb&255);
}
