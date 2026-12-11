static int item_icon(lua_State* L){
    run_context* ctx=context(L);if(!ctx->managed)return luaL_error(L,"item icons require managed Execute");luaL_checktype(L,1,LUA_TNUMBER);
    double raw=lua_tonumber(L,1);if(!isfinite(raw)||floor(raw)!=raw||raw<0||raw>32767)return luaL_error(L,"item icon slot must be an integer from 0 to 32767");
    int slot=(int)raw,source=0,size=32,overlays=1,glint=1;
    if(!lua_isnoneornil(L,2)){
        luaL_checktype(L,2,LUA_TTABLE);lua_pushnil(L);
        while(lua_next(L,2)){
            if(lua_type(L,-2)!=LUA_TSTRING)return luaL_error(L,"item icon options must have named keys");size_t length=0;const char* key=lua_tolstring(L,-2,&length);
            if(length==6&&!memcmp(key,"source",6)){
                luaL_checktype(L,-1,LUA_TSTRING);size_t n=0;const char* value=lua_tolstring(L,-1,&n);
                if(n==9&&!memcmp(value,"inventory",9))source=0;else if(n==5&&!memcmp(value,"armor",5))source=1;else if(n==9&&!memcmp(value,"container",9))source=2;else return luaL_error(L,"item icon source must be inventory, armor or container");
            }else if(length==4&&!memcmp(key,"size",4)){luaL_checktype(L,-1,LUA_TNUMBER);double n=lua_tonumber(L,-1);if(!(n>=16&&n<=128)||floor(n)!=n)return luaL_error(L,"item icon size must be an integer from 16 to 128");size=(int)n;}
            else if(length==8&&!memcmp(key,"overlays",8)){luaL_checktype(L,-1,LUA_TBOOLEAN);overlays=lua_toboolean(L,-1);}
            else if(length==5&&!memcmp(key,"glint",5)){luaL_checktype(L,-1,LUA_TBOOLEAN);glint=lua_toboolean(L,-1);}
            else return luaL_error(L,"unknown item icon option");lua_pop(L,1);
        }
    }
    if(slot>(source==0?35:source==1?3:32767))return luaL_error(L,"item icon slot is out of range for its source");
    if(InterlockedCompareExchange(&ctx->icon_count,0,0)>=64){lua_pushnil(L);lua_pushliteral(L,"item icon limit reached; close icons and release their drawing frames");return 2;}
    ULONGLONG now=GetTickCount64();if(now-ctx->icon_window>=1000){ctx->icon_window=now;ctx->icon_requests=0;}
    if(ctx->icon_requests>=32){lua_pushnil(L);lua_pushliteral(L,"item icon rate limit reached (32 requests per second)");return 2;}ctx->icon_requests++;
    if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft item rendering unavailable");JNIEnv* env=ctx->env;
    if(!bundled_game_class(ctx,"catfood.runtime.v28.NbtCopy","catfood/runtime/v28/NbtCopy",catfood_nbt_copy,sizeof(catfood_nbt_copy)))return game_call_error(L,"item NBT copier unavailable");
    gui_capture_ready(L);jclass type=bundled_game_class(ctx,"catfood.runtime.v54.ItemIconQuery","catfood/runtime/v54/ItemIconQuery",catfood_item_icon_query,sizeof(catfood_item_icon_query));
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;IIIZZ)V"):NULL;jobject game=minecraft_instance(ctx),task=init&&game?(*env)->NewObject(env,type,init,game,(jint)slot,(jint)source,(jint)size,(jboolean)overlays,(jboolean)glint):NULL;
    int ok=0;jobjectArray result=task?(jobjectArray)schedule_task(ctx,game,task,1,&ok):NULL;if(!ok||!result||(*env)->ExceptionCheck(env))return game_call_error(L,"Minecraft item icon failed or timed out");
    jsize count=(*env)->GetArrayLength(env,result);if(count==1){jstring status=(jstring)(*env)->GetObjectArrayElement(env,result,0);lua_pushnil(L);chat_text(L,status);return 2;}if(count!=2)return luaL_error(L,"invalid item icon response");
    jbyteArray png=(jbyteArray)(*env)->GetObjectArrayElement(env,result,1);jsize length=png?(*env)->GetArrayLength(env,png):0;if(length<8||length>131072)return luaL_error(L,"invalid item icon bytes");
    lua_draw_image* image=lua_newuserdata(L,sizeof(*image));image->image=NULL;image->owner=ctx;luaL_getmetatable(L,DRAW_IMAGE_META);lua_setmetatable(L,-2);
    void* bytes=lua_newuserdata(L,(size_t)length);(*env)->GetByteArrayRegion(env,png,0,length,bytes);if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy item icon bytes");
    const char* error=NULL;image->image=drawing_image_load(bytes,(size_t)length,&ctx->icon_count,&error);lua_pop(L,1);if(!image->image){lua_pushnil(L);lua_pushstring(L,error);return 2;}return 1;
}
