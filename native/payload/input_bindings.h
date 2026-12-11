static jclass input_bridge_type(lua_State* L){
    run_context* ctx=context(L);if(!ctx->env||!ctx->minecraft){luaL_error(L,"Minecraft input unavailable");return NULL;}
    jclass type=bundled_game_class(ctx,"catfood.runtime.v46.InputBridge","catfood/runtime/v46/InputBridge",catfood_input_bridge,sizeof(catfood_input_bridge));
    if(!type)game_call_error(L,"input mappings unavailable");return type;
}
static int input_call(lua_State* L){
    int action=(int)bounded_integer_argument(L,1,6,0);run_context* ctx=context(L);
    if(action!=0&&!ctx->managed)return luaL_error(L,"input holds require managed Execute");
    int code=action==1?key_code(L,2):action==2?(int)bounded_integer_argument(L,2,15,0)-100:0;
    if(action!=0)luaL_checktype(L,3,LUA_TBOOLEAN);int down=lua_toboolean(L,3);
    jclass type=input_bridge_type(L);JNIEnv* env=ctx->env;jobject game=minecraft_instance(ctx);
    if(!ctx->input_bridge){jmethodID create=(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;)V");jobject bridge=create&&game?(*env)->NewObject(env,type,create,game):NULL;if(!bridge||(*env)->ExceptionCheck(env))return game_call_error(L,"input mappings unavailable");ctx->input_bridge=(*env)->NewGlobalRef(env,bridge);if(!ctx->input_bridge)return luaL_error(L,"could not retain input bridge");}
    jmethodID init=(*env)->GetMethodID(env,type,"<init>","(Lcatfood/runtime/v46/InputBridge;IIZ)V");jobject task=init?(*env)->NewObject(env,type,init,ctx->input_bridge,action==2?1:action,code,down?JNI_TRUE:JNI_FALSE):NULL;
    int ok=0;jobject result=task?schedule_task(ctx,game,task,1,&ok):NULL;if(!ok||!result||(*env)->ExceptionCheck(env))return game_call_error(L,"input operation failed");
    if(action==0){jintArray array=(jintArray)result;if((*env)->GetArrayLength(env,array)!=8)return luaL_error(L,"invalid cursor response");jint values[8];(*env)->GetIntArrayRegion(env,array,0,8,values);const char* names[]={"x","y","gui_x","gui_y","width","height","gui_width","gui_height"};lua_createtable(L,0,8);for(int i=0;i<8;i++){lua_pushinteger(L,values[i]);lua_setfield(L,-2,names[i]);}}
    else if(action==1||action==2)lua_pushboolean(L,java_boolean(env,result));else lua_pushnumber(L,java_number(env,result));return 1;
}
static void input_close_context(run_context* ctx){
    if(!ctx||!ctx->env||!ctx->input_bridge)return;JNIEnv* env=ctx->env;jclass type=(*env)->GetObjectClass(env,ctx->input_bridge);jmethodID close=type?(*env)->GetMethodID(env,type,"close","()V"):NULL;if(close)(*env)->CallVoidMethod(env,ctx->input_bridge,close);if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);if(type)(*env)->DeleteLocalRef(env,type);(*env)->DeleteGlobalRef(env,ctx->input_bridge);ctx->input_bridge=NULL;
}
static void initialize_input(lua_State* L){lua_pushcfunction(L,input_call);lua_pushcclosure(L,protected_game_call,1);lua_setglobal(L,"__catfood_input");}
