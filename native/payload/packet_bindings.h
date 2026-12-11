static jmethodID bridge_method(JNIEnv* env,jobject bridge,const char* name,const char* signature){jclass type=(*env)->GetObjectClass(env,bridge);jmethodID result=type?(*env)->GetMethodID(env,type,name,signature):NULL;if(type)(*env)->DeleteLocalRef(env,type);return result;}
static jmethodID packet_method(run_context* ctx,const char* name,const char* signature){return bridge_method(ctx->env,ctx->packet_bridge,name,signature);}
static jobject new_packet_bridge(lua_State* L){
    run_context* ctx=context(L);if(!ctx->managed)return luaL_error(L,"packets require managed Execute"),NULL;
    if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft packet integration unavailable"),NULL;
    JNIEnv* env=ctx->env;jclass type=bundled_game_class(ctx,"catfood.runtime.v44.PacketBridge","catfood/runtime/v44/PacketBridge",catfood_packet_bridge,sizeof(catfood_packet_bridge));
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;)V"):NULL;jobject game=minecraft_instance(ctx),bridge=init&&game?(*env)->NewObject(env,type,init,game):NULL;
    if(!bridge||(*env)->ExceptionCheck(env)){capture_java_exception(ctx);game_call_error(L,"Minecraft packet mappings unavailable");return NULL;}
    jobject retained=(*env)->NewGlobalRef(env,bridge);if(!retained)luaL_error(L,"could not retain packet bridge");return retained;
}
static jobject packet_bridge(lua_State* L){run_context* ctx=context(L);if(!ctx->packet_bridge)ctx->packet_bridge=new_packet_bridge(L);return ctx->packet_bridge;}
static void dispose_packet_bridge(run_context* ctx,jobject* target){
    if(!ctx||!*target||!ctx->env)return;JNIEnv* env=ctx->env;jmethodID close=bridge_method(env,*target,"close","()V");if(close)(*env)->CallVoidMethod(env,*target,close);if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);(*env)->DeleteGlobalRef(env,*target);*target=NULL;
}
static void packet_close_context(run_context* ctx){if(ctx)dispose_packet_bridge(ctx,&ctx->packet_bridge);}
static void packet_cancel_task(run_context* ctx,unsigned owner){if(!ctx||!ctx->packet_bridge||!ctx->env)return;JNIEnv* env=ctx->env;jmethodID cancel=packet_method(ctx,"cancel","(I)V");if(cancel)(*env)->CallVoidMethod(env,ctx->packet_bridge,cancel,(jint)owner);if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);}
static double java_number(JNIEnv* env,jobject value){jclass type=(*env)->FindClass(env,"java/lang/Number");jmethodID method=type?(*env)->GetMethodID(env,type,"doubleValue","()D"):NULL;double result=value&&method?(*env)->CallDoubleMethod(env,value,method):0;if(type)(*env)->DeleteLocalRef(env,type);return result;}
static int java_boolean(JNIEnv* env,jobject value){jclass type=(*env)->FindClass(env,"java/lang/Boolean");jmethodID method=type?(*env)->GetMethodID(env,type,"booleanValue","()Z"):NULL;int result=value&&method?(*env)->CallBooleanMethod(env,value,method):0;if(type)(*env)->DeleteLocalRef(env,type);return result;}
static void java_text(lua_State* L,jstring value){JNIEnv* env=context(L)->env;if(!value){lua_pushnil(L);return;}jsize length=(*env)->GetStringLength(env,value);if(length>1024)luaL_error(L,"Java text exceeds 1024 UTF-16 units");wchar_t text[1024];if(length)(*env)->GetStringRegion(env,value,0,length,(jchar*)text);network_wide(L,text,(size_t)length);}
static int packet_configure(lua_State* L){
    int mask=(int)bounded_integer_argument(L,1,3,0);if(mask<0)return luaL_error(L,"invalid packet direction");luaL_checktype(L,3,LUA_TBOOLEAN);int payload=lua_toboolean(L,3);int values[256];size_t count=0;int all=lua_isnoneornil(L,2);
    if(!all){count=dense_array_count(L,2,256,"packet IDs");for(size_t i=0;i<count;i++){lua_rawgeti(L,2,(int)i+1);values[i]=(int)bounded_integer_argument(L,lua_gettop(L),2147483647,0);lua_pop(L,1);}}
    run_context* ctx=context(L);jobject bridge=packet_bridge(L);JNIEnv* env=ctx->env;jintArray ids=NULL;if(!all){ids=(*env)->NewIntArray(env,(jsize)count);if(ids&&count)(*env)->SetIntArrayRegion(env,ids,0,(jsize)count,(jint*)values);}
    jmethodID configure=packet_method(ctx,"configure","(I[IZ)V");if(configure)(*env)->CallVoidMethod(env,bridge,configure,mask,ids,payload?JNI_TRUE:JNI_FALSE);if((*env)->ExceptionCheck(env))return game_call_error(L,"packet capture unavailable");lua_pushboolean(L,1);return 1;
}
static int packet_rule(lua_State* L){
    int mask=(int)bounded_integer_argument(L,1,3,0),id=lua_isnoneornil(L,2)?-1:(int)bounded_integer_argument(L,2,2147483647,0);if(mask<1)return luaL_error(L,"packet filter direction is empty");
    wchar_t text[1025];int characters=0;if(!lua_isnoneornil(L,3)){luaL_checktype(L,3,LUA_TSTRING);size_t length=0;const char* value=lua_tolstring(L,3,&length);if(!length||length>4096||memchr(value,0,length))return luaL_error(L,"invalid packet class name");characters=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,value,(int)length,text,1024);if(!characters)return luaL_error(L,"invalid packet class name");}
    run_context* ctx=context(L);jobject bridge=packet_bridge(L);JNIEnv* env=ctx->env;jstring name=characters?(*env)->NewString(env,(jchar*)text,characters):NULL;jmethodID add=packet_method(ctx,"addRule","(IILjava/lang/String;)I");jint result=add?(*env)->CallIntMethod(env,bridge,add,mask,id,name):0;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"packet filter unavailable");lua_pushinteger(L,result);return 1;
}
static int packet_unrule(lua_State* L){unsigned id=(unsigned)bounded_integer_argument(L,1,2147483647,0);run_context* ctx=context(L);if(!ctx->packet_bridge){lua_pushboolean(L,0);return 1;}JNIEnv* env=ctx->env;jmethodID remove=packet_method(ctx,"removeRule","(I)Z");jboolean result=remove?(*env)->CallBooleanMethod(env,ctx->packet_bridge,remove,(jint)id):JNI_FALSE;jmethodID update=packet_method(ctx,"update","()V");if(update)(*env)->CallVoidMethod(env,ctx->packet_bridge,update);if((*env)->ExceptionCheck(env))return game_call_error(L,"packet filter removal failed");lua_pushboolean(L,result);return 1;}
static int packet_status(lua_State* L){
    run_context* ctx=context(L);jobject bridge=packet_bridge(L);JNIEnv* env=ctx->env;jmethodID status=packet_method(ctx,"status","()[Ljava/lang/Object;");jobjectArray values=status?(jobjectArray)(*env)->CallObjectMethod(env,bridge,status):NULL;if(!values||(*env)->ExceptionCheck(env))return game_call_error(L,"packet status unavailable");
    const char* names[]={"connected","ready","generation","queued","dropped","captured","cancelled","error"};lua_createtable(L,0,8);
    for(int i=0;i<8;i++){jobject value=(*env)->GetObjectArrayElement(env,values,i);if(i<2)lua_pushboolean(L,java_boolean(env,value));else if(i==7)java_text(L,(jstring)value);else lua_pushnumber(L,java_number(env,value));lua_setfield(L,-2,names[i]);if(value)(*env)->DeleteLocalRef(env,value);}return 1;
}
static int packet_drain(lua_State* L){
    int maximum=(int)bounded_integer_argument(L,1,64,0);if(!maximum)return luaL_error(L,"packet poll limit must be from 1 to 64");run_context* ctx=context(L);jobject bridge=packet_bridge(L);JNIEnv* env=ctx->env;jmethodID drain=packet_method(ctx,"drain","(I)[Ljava/lang/Object;");jobjectArray response=drain?(jobjectArray)(*env)->CallObjectMethod(env,bridge,drain,maximum):NULL;if(!response||(*env)->ExceptionCheck(env))return game_call_error(L,"packet capture read failed");
    jobjectArray rows=(jobjectArray)(*env)->GetObjectArrayElement(env,response,0);jsize count=rows?(*env)->GetArrayLength(env,rows):0;lua_createtable(L,count,0);
    for(jsize i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,rows,i);lua_createtable(L,0,10);lua_pushliteral(L,"play");lua_setfield(L,-2,"state");
        const char* names[]={"direction","id","class_name","data","truncated","cancelled","sequence","time","generation"};
        for(int k=0;k<9;k++){jobject value=(*env)->GetObjectArrayElement(env,row,k);
            if(k==0)lua_pushstring(L,java_number(env,value)==1?"incoming":"outgoing");
            else if(k==1){double id=java_number(env,value);if(id<0)lua_pushnil(L);else lua_pushnumber(L,id);}
            else if(k==2)java_text(L,(jstring)value);
            else if(k==3){if(!value)lua_pushnil(L);else{jsize size=(*env)->GetArrayLength(env,(jbyteArray)value);if(size>65536)return luaL_error(L,"packet payload exceeds capture limit");char* bytes=lua_newuserdata(L,size?size:1);if(size)(*env)->GetByteArrayRegion(env,(jbyteArray)value,0,size,(jbyte*)bytes);lua_pushlstring(L,bytes,size);lua_remove(L,-2);}}
            else if(k==4||k==5)lua_pushboolean(L,java_boolean(env,value));else lua_pushnumber(L,java_number(env,value));
            lua_setfield(L,-2,names[k]);if(value)(*env)->DeleteLocalRef(env,value);
        }lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,row);
    }
    jobject lost=(*env)->GetObjectArrayElement(env,response,1);lua_pushnumber(L,java_number(env,lost));return 2;
}
static unsigned packet_owner(lua_State* L){run_context* ctx=context(L);if(!ctx->managed||ctx->active_task<0||ctx->tasks[ctx->active_task].thread!=L)luaL_error(L,"packet sends require the managed main task or task.spawn");return ctx->tasks[ctx->active_task].token;}
static int packet_submit(lua_State* L){
    unsigned owner=packet_owner(L);int id=(int)bounded_integer_argument(L,1,2147483647,0);luaL_checktype(L,2,LUA_TSTRING);size_t length=0;const char* bytes=lua_tolstring(L,2,&length);if(length>65536)return luaL_error(L,"packet payload exceeds 64 KiB");luaL_checktype(L,3,LUA_TNUMBER);double seconds=lua_tonumber(L,3);if(!(seconds>=.01&&seconds<=5))return luaL_error(L,"packet timeout must be from 0.01 to 5 seconds");
    run_context* ctx=context(L);jobject bridge=packet_bridge(L);JNIEnv* env=ctx->env;jbyteArray data=(*env)->NewByteArray(env,(jsize)length);if(data&&length)(*env)->SetByteArrayRegion(env,data,0,(jsize)length,(jbyte*)bytes);jmethodID submit=packet_method(ctx,"submit","(II[BI)I");jint result=data&&submit?(*env)->CallIntMethod(env,bridge,submit,(jint)owner,id,data,(jint)ceil(seconds*1000)):0;
    if(!result||(*env)->ExceptionCheck(env))return game_call_error(L,"packet send unavailable");lua_pushinteger(L,result);return 1;
}
static int packet_poll(lua_State* L){
    packet_owner(L);unsigned id=(unsigned)bounded_integer_argument(L,1,2147483647,0);run_context* ctx=context(L);jobject bridge=packet_bridge(L);JNIEnv* env=ctx->env;jmethodID poll=packet_method(ctx,"poll","(I)[Ljava/lang/Object;");jobjectArray result=poll?(jobjectArray)(*env)->CallObjectMethod(env,bridge,poll,(jint)id):NULL;if(!result||(*env)->ExceptionCheck(env))return game_call_error(L,"packet send status unavailable");jobject done=(*env)->GetObjectArrayElement(env,result,0),success=(*env)->GetObjectArrayElement(env,result,1),error=(*env)->GetObjectArrayElement(env,result,2);lua_pushboolean(L,java_boolean(env,done));lua_pushboolean(L,java_boolean(env,success));java_text(L,(jstring)error);return 3;
}
static int packet_close(lua_State* L){packet_close_context(context(L));return 0;}
static void initialize_packets(lua_State* L){
    static const luaL_Reg functions[]={{"configure",packet_configure},{"rule",packet_rule},{"unrule",packet_unrule},{"status",packet_status},{"drain",packet_drain},{"submit",packet_submit},{"poll",packet_poll},{"close",packet_close},{NULL,NULL}};
    lua_newtable(L);for(const luaL_Reg* f=functions;f->name;f++){lua_pushcfunction(L,f->func);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,f->name);}lua_setglobal(L,"__catfood_packets");
}
