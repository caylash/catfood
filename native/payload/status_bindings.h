static void status_close_context(run_context* ctx){
    if(ctx&&ctx->status_bridge){(*ctx->env)->DeleteGlobalRef(ctx->env,ctx->status_bridge);ctx->status_bridge=NULL;}
}
static int status_close(lua_State* L){status_close_context(context(L));return 0;}
static int status_open(lua_State* L){
    run_context* ctx=context(L);if(!ctx->managed)return luaL_error(L,"player events require managed Execute");
    if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft player events unavailable");
    if(ctx->status_bridge){lua_pushboolean(L,1);return 1;}JNIEnv* env=ctx->env;
    if(!bundled_game_class(ctx,"catfood.runtime.v34.EffectsQuery","catfood/runtime/v34/EffectsQuery",catfood_effects_query,sizeof(catfood_effects_query)))return game_call_error(L,"player effect helper unavailable");
    jclass type=bundled_game_class(ctx,"catfood.runtime.v50.PlayerStatusBridge","catfood/runtime/v50/PlayerStatusBridge",catfood_player_status_bridge,sizeof(catfood_player_status_bridge));
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;)V"):NULL;jobject game=minecraft_instance(ctx),bridge=init&&game?(*env)->NewObject(env,type,init,game):NULL;
    if(bridge)ctx->status_bridge=(*env)->NewGlobalRef(env,bridge);
    if(!ctx->status_bridge||(*env)->ExceptionCheck(env)){capture_java_exception(ctx);status_close_context(ctx);return game_call_error(L,"player event sampler unavailable");}lua_pushboolean(L,1);return 1;
}
static int status_sample(lua_State* L){
    run_context* ctx=context(L);if(!ctx->status_bridge)return luaL_error(L,"player event sampler is closed");luaL_checktype(L,1,LUA_TBOOLEAN);JNIEnv* env=ctx->env;
    jclass type=(*env)->GetObjectClass(env,ctx->status_bridge);jfieldID effects=type?(*env)->GetFieldID(env,type,"includeEffects","Z"):NULL;if(effects)(*env)->SetBooleanField(env,ctx->status_bridge,effects,lua_toboolean(L,1)?JNI_TRUE:JNI_FALSE);
    if(!effects||(*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"player effect selector unavailable");}
    jobject game=minecraft_instance(ctx);int ok=0;jobjectArray result=game?(jobjectArray)schedule_task(ctx,game,ctx->status_bridge,1,&ok):NULL;
    if(!ok||!result||(*env)->ExceptionCheck(env))return game_call_error(L,"player status snapshot unavailable");
    if((*env)->GetArrayLength(env,result)!=13)return luaL_error(L,"invalid player status snapshot");
    const char* names[]={"present","world_present","player_token","world_token","health","hunger","armor","experience","level","hotbar","alive","uuid"};connection_fields(L,result,names,"bbnnnnnnnnbs");
    jobjectArray rows=(jobjectArray)(*env)->GetObjectArrayElement(env,result,12);
    if(rows){
        jsize count=(*env)->GetArrayLength(env,rows);if(count>256)return luaL_error(L,"player effect limit exceeded");lua_createtable(L,count,0);
        for(jsize i=0;i<count;i++){
            jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,rows,i);jstring name=(jstring)(*env)->GetObjectArrayElement(env,row,0),registry=(jstring)(*env)->GetObjectArrayElement(env,row,2);jintArray data=(jintArray)(*env)->GetObjectArrayElement(env,row,1);
            if(!data||(*env)->GetArrayLength(env,data)!=5)return luaL_error(L,"invalid player effect snapshot");jint values[5];(*env)->GetIntArrayRegion(env,data,0,5,values);
            lua_createtable(L,0,8);chat_text(L,name);lua_setfield(L,-2,"name");if(registry){chat_text(L,registry);lua_setfield(L,-2,"registry_name");}
            const char* fields[]={"id","amplifier","duration","ambient","particles"};for(int j=0;j<5;j++){if(j>=3)lua_pushboolean(L,values[j]);else lua_pushinteger(L,values[j]);lua_setfield(L,-2,fields[j]);}
            lua_pushnumber(L,(lua_Number)values[1]+1);lua_setfield(L,-2,"level");lua_rawseti(L,-2,i+1);
            (*env)->DeleteLocalRef(env,name);if(registry)(*env)->DeleteLocalRef(env,registry);(*env)->DeleteLocalRef(env,data);(*env)->DeleteLocalRef(env,row);
        }
        lua_setfield(L,-2,"effects");(*env)->DeleteLocalRef(env,rows);
    }
    return 1;
}
static void initialize_status(lua_State* L){
    static const luaL_Reg functions[]={{"open",status_open},{"sample",status_sample},{"close",status_close},{NULL,NULL}};lua_newtable(L);
    for(const luaL_Reg* f=functions;f->name;f++){lua_pushcfunction(L,f->func);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,f->name);}lua_setglobal(L,"__catfood_status");
}
