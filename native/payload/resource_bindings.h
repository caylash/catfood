static jclass registry_query_type(lua_State* L){
    run_context* ctx=context(L);if(!ctx->env||!ctx->minecraft){luaL_error(L,"Minecraft registries unavailable");return NULL;}
    jclass type=bundled_game_class(ctx,"catfood.runtime.v45.RegistryQuery","catfood/runtime/v45/RegistryQuery",catfood_registry_query,sizeof(catfood_registry_query));
    if(!type)game_call_error(L,"registry mappings unavailable");return type;
}
static jstring resource_string(lua_State* L,int index){
    luaL_checktype(L,index,LUA_TSTRING);size_t length=0;const char* text=lua_tolstring(L,index,&length);wchar_t wide[257];
    if(length>1024||memchr(text,0,length))luaL_error(L,"invalid resource text");
    int count=length?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,text,(int)length,wide,256):0;
    if(length&&!count)luaL_error(L,"resource text must be valid UTF-8 of at most 256 UTF-16 units");
    for(int i=0;i<count;i++)if(wide[i]<32||(wide[i]>=127&&wide[i]<=159))luaL_error(L,"resource text contains a control character");
    return (*context(L)->env)->NewString(context(L)->env,(const jchar*)wide,count);
}
static int resource_query(lua_State* L){
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jclass type=registry_query_type(L);
    int limit=(int)bounded_integer_argument(L,3,256,0),offset=(int)bounded_integer_argument(L,4,65536,0);
    jstring kind=resource_string(L,1),query=resource_string(L,2);
    jmethodID init=(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/String;Ljava/lang/String;II)V");jobject game=minecraft_instance(ctx);
    jobject task=init&&game?(*env)->NewObject(env,type,init,game,kind,query,limit,offset):NULL;
    int ok=0;jobjectArray result=task?(jobjectArray)schedule_task(ctx,game,task,1,&ok):NULL;
    if(!ok||!result||(*env)->ExceptionCheck(env))return game_call_error(L,"registry query failed");
    jobjectArray rows=(jobjectArray)(*env)->GetObjectArrayElement(env,result,0);jobject total=(*env)->GetObjectArrayElement(env,result,1);
    int count=rows?(*env)->GetArrayLength(env,rows):0;if(count>256)return luaL_error(L,"registry response exceeds 256 entries");
    lua_createtable(L,count,0);
    for(int i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,rows,i);lua_createtable(L,0,3);
        const char* names[]={"registry_name","id","name"};
        for(int k=0;k<3;k++){jobject value=(*env)->GetObjectArrayElement(env,row,k);if(k==1){if(value)lua_pushnumber(L,java_number(env,value));else lua_pushnil(L);}else java_text(L,(jstring)value);lua_setfield(L,-2,names[k]);if(value)(*env)->DeleteLocalRef(env,value);}
        lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,row);
    }
    lua_pushnumber(L,java_number(env,total));return 2;
}
static jclass sound_bridge_type(lua_State* L){
    registry_query_type(L);run_context* ctx=context(L);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v45.SoundBridge","catfood/runtime/v45/SoundBridge",catfood_sound_bridge,sizeof(catfood_sound_bridge));
    if(!type)game_call_error(L,"sound mappings unavailable");return type;
}
static int resource_sound(lua_State* L){
    run_context* ctx=context(L);if(!ctx->managed)return luaL_error(L,"sound playback requires managed Execute");
    jclass type=sound_bridge_type(L);JNIEnv* env=ctx->env;
    int action=(int)bounded_integer_argument(L,1,4,0),token=(int)bounded_integer_argument(L,2,2147483647,0);
    jstring key=resource_string(L,3);double volume=luaL_checknumber(L,4),pitch=luaL_checknumber(L,5);
    if(action<1||!(volume>=0&&volume<=1)||!(pitch>=.5&&pitch<=2))return luaL_error(L,"invalid sound arguments");
    jobject game=minecraft_instance(ctx);
    if(!ctx->sound_bridge){
        jmethodID create=(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;)V");jobject bridge=create&&game?(*env)->NewObject(env,type,create,game):NULL;
        if(!bridge||(*env)->ExceptionCheck(env))return game_call_error(L,"sound mappings unavailable");
        ctx->sound_bridge=(*env)->NewGlobalRef(env,bridge);if(!ctx->sound_bridge)return luaL_error(L,"could not retain sound bridge");
    }
    jmethodID init=(*env)->GetMethodID(env,type,"<init>","(Lcatfood/runtime/v45/SoundBridge;IILjava/lang/String;FF)V");
    jobject task=init?(*env)->NewObject(env,type,init,ctx->sound_bridge,action,token,key,(jfloat)volume,(jfloat)pitch):NULL;
    int ok=0;jobject result=task?schedule_task(ctx,game,task,1,&ok):NULL;
    if(!ok||!result||(*env)->ExceptionCheck(env))return game_call_error(L,"sound operation failed");
    if(action==4){jintArray ids=(jintArray)result;jsize count=(*env)->GetArrayLength(env,ids);if(count>32)return luaL_error(L,"invalid sound response");jint values[32];if(count)(*env)->GetIntArrayRegion(env,ids,0,count,values);lua_createtable(L,count,0);for(int i=0;i<count;i++){lua_pushinteger(L,values[i]);lua_rawseti(L,-2,i+1);}}
    else if(action==1)lua_pushnumber(L,java_number(env,result));else lua_pushboolean(L,java_boolean(env,result));return 1;
}
static void sound_close_context(run_context* ctx){
    if(!ctx||!ctx->env||!ctx->sound_bridge)return;JNIEnv* env=ctx->env;jclass type=(*env)->GetObjectClass(env,ctx->sound_bridge);
    jmethodID close=type?(*env)->GetMethodID(env,type,"close","()V"):NULL;if(close)(*env)->CallVoidMethod(env,ctx->sound_bridge,close);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteGlobalRef(env,ctx->sound_bridge);ctx->sound_bridge=NULL;
}
static void initialize_resources(lua_State* L){
    static const luaL_Reg functions[]={{"query",resource_query},{"sound",resource_sound},{NULL,NULL}};
    lua_newtable(L);for(const luaL_Reg* f=functions;f->name;f++){lua_pushcfunction(L,f->func);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,f->name);}lua_setglobal(L,"__catfood_resources");
}
