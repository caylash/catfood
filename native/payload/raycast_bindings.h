static int world_raycast(lua_State* L){
    double coordinates[6];const char* axes[]={"x","y","z"};
    for(int point=0;point<2;point++){
        luaL_checktype(L,point+1,LUA_TTABLE);
        for(int axis=0;axis<3;axis++){
            lua_pushstring(L,axes[axis]);lua_rawget(L,point+1);luaL_checktype(L,-1,LUA_TNUMBER);double value=lua_tonumber(L,-1);lua_pop(L,1);
            if(!isfinite(value)||fabs(value)>30000000)return luaL_error(L,"raycast coordinates must be finite and between -30000000 and 30000000");coordinates[point*3+axis]=value;
        }
    }
    double length2=0;for(int i=0;i<3;i++){double d=coordinates[i+3]-coordinates[i];length2+=d*d;}if(!(length2>0&&length2<=96*96+1e-8))return luaL_error(L,"raycast length must be greater than zero and at most 96 blocks");
    int liquid=0,ignore_no_collision=0;
    if(!lua_isnoneornil(L,3)){
        luaL_checktype(L,3,LUA_TTABLE);lua_pushnil(L);
        while(lua_next(L,3)){
            if(lua_type(L,-2)!=LUA_TSTRING||lua_type(L,-1)!=LUA_TBOOLEAN)return luaL_error(L,"raycast options must be named booleans");size_t size=0;const char* name=lua_tolstring(L,-2,&size);
            if(size==14&&!memcmp(name,"stop_on_liquid",14))liquid=lua_toboolean(L,-1);
            else if(size==21&&!memcmp(name,"ignore_non_collidable",21))ignore_no_collision=lua_toboolean(L,-1);
            else return luaL_error(L,"unknown raycast option");lua_pop(L,1);
        }
    }
    run_context* ctx=context(L);if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft raycasting unavailable");JNIEnv* env=ctx->env;
    jclass type=bundled_game_class(ctx,"catfood.runtime.v52.RaycastQuery","catfood/runtime/v52/RaycastQuery",catfood_raycast_query,sizeof(catfood_raycast_query));
    jdoubleArray points=(*env)->NewDoubleArray(env,6);if(points)(*env)->SetDoubleArrayRegion(env,points,0,6,coordinates);
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;[DZZ)V"):NULL;jobject game=minecraft_instance(ctx),task=init&&game&&points?(*env)->NewObject(env,type,init,game,points,(jboolean)liquid,(jboolean)ignore_no_collision):NULL;
    int ok=0;jobjectArray result=task?(jobjectArray)schedule_task(ctx,game,task,1,&ok):NULL;if(!ok||!result||(*env)->ExceptionCheck(env))return game_call_error(L,"Minecraft raycast failed or timed out");
    jsize count=(*env)->GetArrayLength(env,result);if(count!=1&&count!=4)return luaL_error(L,"invalid raycast response");
    jstring status=(jstring)(*env)->GetObjectArrayElement(env,result,0);
    if(count==1){lua_pushnil(L);chat_text(L,status);return 2;}
    jintArray block=(jintArray)(*env)->GetObjectArrayElement(env,result,1);jdoubleArray point=(jdoubleArray)(*env)->GetObjectArrayElement(env,result,2);jstring face=(jstring)(*env)->GetObjectArrayElement(env,result,3);
    if(!block||!point||!face||(*env)->GetArrayLength(env,block)!=3||(*env)->GetArrayLength(env,point)!=4)return luaL_error(L,"invalid raycast fields");
    jint values[3];double hit[4];(*env)->GetIntArrayRegion(env,block,0,3,values);(*env)->GetDoubleArrayRegion(env,point,0,4,hit);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy raycast hit");
    lua_createtable(L,0,6);for(int i=0;i<3;i++){lua_pushinteger(L,values[i]);lua_setfield(L,-2,axes[i]);}chat_text(L,face);lua_setfield(L,-2,"face");lua_pushnumber(L,hit[3]);lua_setfield(L,-2,"distance");
    lua_createtable(L,0,3);for(int i=0;i<3;i++){lua_pushnumber(L,hit[i]);lua_setfield(L,-2,axes[i]);}lua_setfield(L,-2,"hit_position");chat_text(L,status);return 2;
}
