#define FONT_CACHE_META "Catfood cached Minecraft text"
typedef struct font_cache_entry {draw_image* image;int length,size,shadow,width,height;COLORREF color;ULONGLONG epoch,stamp;wchar_t text[256];} font_cache_entry;
static int font_options(lua_State* L,int index,int command,int* size,int* shadow){
    *size=0;*shadow=0;int game=0;if(lua_isnoneornil(L,index))return 0;
    if(!lua_istable(L,index)){if(command)return luaL_error(L,"expected text options");double n=luaL_checknumber(L,index);if(!(n>=8&&n<=128)||floor(n)!=n)return luaL_error(L,"text size must be an integer from 8 to 128");*size=(int)n;return 0;}
    if(!command){lua_pushnil(L);while(lua_next(L,index)){size_t n=0;const char* key=lua_type(L,-2)==LUA_TSTRING?lua_tolstring(L,-2,&n):NULL;if(!key||!((n==4&&!memcmp(key,"font",4))||(n==4&&!memcmp(key,"size",4))||(n==6&&!memcmp(key,"shadow",6))))return luaL_error(L,"unknown text option");lua_pop(L,1);}}
    lua_pushliteral(L,"font");lua_rawget(L,index);if(!lua_isnil(L,-1)){luaL_checktype(L,-1,LUA_TSTRING);size_t n=0;const char* value=lua_tolstring(L,-1,&n);if(n==9&&!memcmp(value,"minecraft",9))game=1;else if(n!=6||memcmp(value,"system",6))return luaL_error(L,"text font must be system or minecraft");}lua_pop(L,1);
    lua_pushliteral(L,"size");lua_rawget(L,index);if(!lua_isnil(L,-1)){luaL_checktype(L,-1,LUA_TNUMBER);double n=lua_tonumber(L,-1);if(!((n>=8&&n<=128)||(command&&n==0))||floor(n)!=n)return luaL_error(L,"text size must be an integer from 8 to 128");*size=(int)n;}lua_pop(L,1);
    lua_pushliteral(L,"shadow");lua_rawget(L,index);if(!lua_isnil(L,-1)){luaL_checktype(L,-1,LUA_TBOOLEAN);*shadow=lua_toboolean(L,-1);}lua_pop(L,1);if(*shadow&&!game)return luaL_error(L,"text shadows require font=minecraft");return game;
}
static int gui_capture_ready(lua_State* L){
    run_context* ctx=context(L);if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft GUI rendering unavailable");
    if(!bundled_game_class(ctx,"catfood.runtime.v54.GuiCapture","catfood/runtime/v54/GuiCapture",catfood_gui_capture,sizeof(catfood_gui_capture)))return game_call_error(L,"GUI capture mappings unavailable");return 1;
}
static jclass font_resources_type(lua_State* L){
    gui_capture_ready(L);run_context* ctx=context(L);jclass type=bundled_game_class(ctx,"catfood.runtime.v54.FontResources","catfood/runtime/v54/FontResources",catfood_font_resources,sizeof(catfood_font_resources));if(!type)game_call_error(L,"font resource observer unavailable");return type;
}
static ULONGLONG font_epoch(lua_State* L){
    JNIEnv* env=context(L)->env;jclass type=font_resources_type(L);jmethodID method=(*env)->GetStaticMethodID(env,type,"epoch","()J");jlong epoch=method?(*env)->CallStaticLongMethod(env,type,method):0;if(!method||(*env)->ExceptionCheck(env))game_call_error(L,"font resource generation unavailable");return (ULONGLONG)epoch;
}
static jobjectArray font_query(lua_State* L,const wchar_t* text,int length,int size,int shadow,COLORREF color,int mode,int limit,int* width,int* height,ULONGLONG* epoch){
    run_context* ctx=context(L);font_resources_type(L);JNIEnv* env=ctx->env;
    jclass type=bundled_game_class(ctx,"catfood.runtime.v54.FontQuery","catfood/runtime/v54/FontQuery",catfood_font_query,sizeof(catfood_font_query));jstring value=(*env)->NewString(env,(const jchar*)text,length);
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/String;IZIII)V"):NULL;jobject game=minecraft_instance(ctx);jint rgb=(GetRValue(color)<<16)|(GetGValue(color)<<8)|GetBValue(color);
    jobject task=init&&game&&value?(*env)->NewObject(env,type,init,game,value,(jint)size,(jboolean)shadow,rgb,(jint)mode,(jint)limit):NULL;int ok=0;jobjectArray result=task?(jobjectArray)schedule_task(ctx,game,task,1,&ok):NULL;
    if(!ok||!result||(*env)->ExceptionCheck(env)){game_call_error(L,"Minecraft font query failed or timed out");return NULL;}if((*env)->GetArrayLength(env,result)!=3)luaL_error(L,"invalid font response");
    jintArray metrics=(jintArray)(*env)->GetObjectArrayElement(env,result,0);if(!metrics||(*env)->GetArrayLength(env,metrics)!=2)luaL_error(L,"invalid font metrics");jint numbers[2];(*env)->GetIntArrayRegion(env,metrics,0,2,numbers);*width=numbers[0];*height=numbers[1];
    jobject generation=(*env)->GetObjectArrayElement(env,result,1);jclass boxed=(*env)->FindClass(env,"java/lang/Long");jmethodID number=boxed?(*env)->GetMethodID(env,boxed,"longValue","()J"):NULL;if(!generation||!number)game_call_error(L,"invalid font generation");*epoch=(ULONGLONG)(*env)->CallLongMethod(env,generation,number);
    if((*env)->ExceptionCheck(env)||*width<0||*width>32768||*height<1||*height>512)game_call_error(L,"invalid Minecraft font metrics");return result;
}
static void font_measure(lua_State* L,const wchar_t* text,int length,int size,int shadow,int* width,int* height){ULONGLONG epoch;font_query(L,text,length,size,shadow,RGB(255,255,255),0,0,width,height,&epoch);}
static int font_cache_gc(lua_State* L){font_cache_entry* entry=luaL_checkudata(L,1,FONT_CACHE_META);drawing_image_release(entry->image);entry->image=NULL;return 0;}
static void font_clear_cache(lua_State* L){run_context* ctx=context(L);if(ctx->font_cache_ref){luaL_unref(L,LUA_REGISTRYINDEX,ctx->font_cache_ref);ctx->font_cache_ref=0;}}
static draw_image* font_image(lua_State* L,const wchar_t* text,int length,int size,int shadow,COLORREF color,int* width,int* height){
    run_context* ctx=context(L);ULONGLONG epoch=font_epoch(L);
    if(!ctx->font_cache_ref){lua_newtable(L);ctx->font_cache_ref=luaL_ref(L,LUA_REGISTRYINDEX);}
    lua_rawgeti(L,LUA_REGISTRYINDEX,ctx->font_cache_ref);int cache=lua_gettop(L),empty=0,victim=1;ULONGLONG oldest=~(ULONGLONG)0;
    for(int i=1;i<=16;i++){
        lua_rawgeti(L,cache,i);if(lua_isnil(L,-1)){if(!empty)empty=i;}else{
            font_cache_entry* entry=luaL_checkudata(L,-1,FONT_CACHE_META);
            if(entry->epoch==epoch&&entry->length==length&&entry->size==size&&entry->shadow==shadow&&entry->color==color&&!memcmp(entry->text,text,(size_t)length*sizeof(wchar_t))){entry->stamp=++ctx->font_stamp;*width=entry->width;*height=entry->height;draw_image* image=entry->image;lua_remove(L,cache);return image;}
            if(entry->stamp<oldest){oldest=entry->stamp;victim=i;}
        }lua_pop(L,1);
    }
    if(empty)victim=empty;lua_pushnil(L);lua_rawseti(L,cache,victim);
    if(InterlockedCompareExchange(&ctx->font_image_count,0,0)>=32)lua_gc(L,LUA_GCCOLLECT,0);
    if(InterlockedCompareExchange(&ctx->font_image_count,0,0)>=32)luaL_error(L,"Minecraft text image limit reached");
    ULONGLONG now=GetTickCount64();if(now-ctx->font_window>=1000){ctx->font_window=now;ctx->font_requests=0;}if(ctx->font_requests>=64)luaL_error(L,"Minecraft text capture limit reached (64 cache misses per second)");ctx->font_requests++;
    jobjectArray result=font_query(L,text,length,size,shadow,color,1,0,width,height,&epoch);JNIEnv* env=ctx->env;
    if(luaL_newmetatable(L,FONT_CACHE_META)){lua_pushcfunction(L,font_cache_gc);lua_setfield(L,-2,"__gc");lua_pushliteral(L,"cached Minecraft text");lua_setfield(L,-2,"__metatable");}lua_pop(L,1);
    font_cache_entry* entry=lua_newuserdata(L,sizeof(*entry));memset(entry,0,sizeof(*entry));luaL_getmetatable(L,FONT_CACHE_META);lua_setmetatable(L,-2);entry->length=length;entry->size=size;entry->shadow=shadow;entry->color=color;entry->width=*width;entry->height=*height;entry->epoch=epoch;entry->stamp=++ctx->font_stamp;memcpy(entry->text,text,(size_t)length*sizeof(wchar_t));
    if(*width){
        jbyteArray png=(jbyteArray)(*env)->GetObjectArrayElement(env,result,2);jsize n=png?(*env)->GetArrayLength(env,png):0;if(n<8||n>1048576)luaL_error(L,"invalid Minecraft text image");void* bytes=lua_newuserdata(L,(size_t)n);(*env)->GetByteArrayRegion(env,png,0,n,bytes);if((*env)->ExceptionCheck(env))game_call_error(L,"could not copy Minecraft text image");const char* error=NULL;entry->image=drawing_image_load(bytes,(size_t)n,&ctx->font_image_count,&error);lua_pop(L,1);if(!entry->image)luaL_error(L,"Minecraft text image: %s",error);
    }
    lua_pushvalue(L,-1);lua_rawseti(L,cache,victim);lua_remove(L,cache);return entry->image;
}
static int font_layout(lua_State* L,int mode){
    luaL_checktype(L,1,LUA_TSTRING);luaL_checktype(L,2,LUA_TNUMBER);double limit=lua_tonumber(L,2);if(!(limit>=0&&limit<=32768)||floor(limit)!=limit)return luaL_error(L,"text width must be an integer from 0 to 32768");int size=0,shadow=0;if(!font_options(L,3,0,&size,&shadow))return luaL_error(L,"expected Minecraft font options");
    size_t length=0;const char* value=lua_tolstring(L,1,&length);wchar_t wide[256];if(length>1024||memchr(value,0,length)||memchr(value,'\r',length)||(mode==2&&memchr(value,'\n',length)))return luaL_error(L,"invalid Minecraft text");int n=length?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,value,(int)length,wide,256):0;if(length&&!n)return luaL_error(L,"Minecraft text must be valid UTF-8 of at most 256 UTF-16 units");
    int width,height;ULONGLONG epoch;jobjectArray result=font_query(L,wide,n,size,shadow,RGB(255,255,255),mode,(int)limit,&width,&height,&epoch);JNIEnv* env=context(L)->env;jobject data=(*env)->GetObjectArrayElement(env,result,2);
    if(mode==2){chat_text(L,(jstring)data);return 1;}jsize count=(*env)->GetArrayLength(env,(jarray)data);if(count>257)return luaL_error(L,"Minecraft text line limit exceeded");lua_createtable(L,count,0);for(jsize i=0;i<count;i++){jstring line=(jstring)(*env)->GetObjectArrayElement(env,(jobjectArray)data,i);chat_text(L,line);lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,line);}return 1;
}
static int font_truncate(lua_State* L){return font_layout(L,2);}
static int font_wrap(lua_State* L){return font_layout(L,3);}
static void initialize_font(lua_State* L){lua_newtable(L);lua_pushcfunction(L,font_truncate);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,"truncate");lua_pushcfunction(L,font_wrap);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,"wrap");lua_setglobal(L,"__catfood_font");}
