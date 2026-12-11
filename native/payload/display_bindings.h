static jstring display_argument(lua_State* L,int index){
    luaL_checktype(L,index,LUA_TSTRING);size_t length=0;const char* text=lua_tolstring(L,index,&length);wchar_t wide[1024];
    if(length>4096||memchr(text,0,length))luaL_error(L,"invalid translation text");
    int count=length?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,text,(int)length,wide,1024):0;
    if(length&&!count)luaL_error(L,"translation text must be valid UTF-8 of at most 1024 UTF-16 units");
    return (*context(L)->env)->NewString(context(L)->env,(const jchar*)wide,count);
}
static int display_query(lua_State* L,int translate){
    run_context* ctx=context(L);if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft display resources unavailable");JNIEnv* env=ctx->env;
    int count=translate?lua_gettop(L)-1:0;if(count>16)return luaL_error(L,"translation accepts at most 16 arguments");
    jstring key=translate?resource_string(L,1):NULL;jobjectArray args=NULL;
    if(translate){
        jclass object=(*env)->FindClass(env,"java/lang/Object");args=object?(*env)->NewObjectArray(env,count,object,NULL):NULL;
        if(!args)return game_call_error(L,"could not create translation arguments");
        for(int i=0;i<count;i++){
            int index=i+2;int kind=lua_type(L,index);jobject value=NULL;
            if(kind==LUA_TSTRING)value=display_argument(L,index);
            else if(kind==LUA_TBOOLEAN){jclass type=(*env)->FindClass(env,"java/lang/Boolean");jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Z)V"):NULL;if(init)value=(*env)->NewObject(env,type,init,(jboolean)lua_toboolean(L,index));if(type)(*env)->DeleteLocalRef(env,type);}
            else if(kind==LUA_TNUMBER){
                double n=lua_tonumber(L,index);if(!isfinite(n))return luaL_error(L,"translation numbers must be finite");int integral=floor(n)==n&&fabs(n)<=9007199254740991.0;
                jclass type=(*env)->FindClass(env,integral?"java/lang/Long":"java/lang/Double");jmethodID init=type?(*env)->GetMethodID(env,type,"<init>",integral?"(J)V":"(D)V"):NULL;
                if(init)value=integral?(*env)->NewObject(env,type,init,(jlong)n):(*env)->NewObject(env,type,init,(jdouble)n);if(type)(*env)->DeleteLocalRef(env,type);
            }else return luaL_error(L,"translation arguments must be strings, finite numbers or booleans");
            if(!value||(*env)->ExceptionCheck(env))return game_call_error(L,"could not copy translation argument");(*env)->SetObjectArrayElement(env,args,i,value);(*env)->DeleteLocalRef(env,value);
        }
    }
    jclass type=bundled_game_class(ctx,"catfood.runtime.v51.DisplayQuery","catfood/runtime/v51/DisplayQuery",catfood_display_query,sizeof(catfood_display_query));
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/String;[Ljava/lang/Object;)V"):NULL;jobject game=minecraft_instance(ctx),task=init&&game?(*env)->NewObject(env,type,init,game,key,args):NULL;
    int ok=0;jobject result=task?schedule_task(ctx,game,task,1,&ok):NULL;if(!ok||(*env)->ExceptionCheck(env))return game_call_error(L,"Minecraft display query unavailable");
    if(!result)lua_pushnil(L);else if(translate)chat_text(L,(jstring)result);else{const char* names[]={"fov","gamma","gui_scale","language","force_unicode_font","hide_gui","perspective"};connection_fields(L,(jobjectArray)result,names,"nnnsbbn");}return 1;
}
static int display_settings(lua_State* L){return display_query(L,0);}
static int display_translate(lua_State* L){return display_query(L,1);}
