static void board_fields(lua_State* L,jobjectArray row,const char** names,const char* types){
    JNIEnv* env=context(L)->env;lua_createtable(L,0,(int)strlen(types)+1);
    for(int i=0;types[i];i++){jobject value=(*env)->GetObjectArrayElement(env,row,i);if(types[i]=='n')lua_pushnumber(L,java_number(env,value));else if(types[i]=='b')lua_pushboolean(L,java_boolean(env,value));else java_text(L,(jstring)value);lua_setfield(L,-2,names[i]);if(value)(*env)->DeleteLocalRef(env,value);}
}
static void board_scores(lua_State* L,jobjectArray rows){
    JNIEnv* env=context(L)->env;jsize count=(*env)->GetArrayLength(env,rows);if(count>4096)luaL_error(L,"scoreboard score limit exceeded");lua_createtable(L,count,0);const char* names[]={"name","value","text","team"};
    for(jsize i=0;i<count;i++){jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,rows,i);board_fields(L,row,names,"snss");lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,row);}
}
static int world_scoreboard(lua_State* L){
    run_context* ctx=context(L);if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft scoreboard unavailable");JNIEnv* env=ctx->env;
    jclass type=bundled_game_class(ctx,"catfood.runtime.v47.ScoreboardQuery","catfood/runtime/v47/ScoreboardQuery",catfood_scoreboard_query,sizeof(catfood_scoreboard_query));
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;)V"):NULL;jobject game=minecraft_instance(ctx),task=init&&game?(*env)->NewObject(env,type,init,game):NULL;
    int ok=0;jobjectArray result=task?(jobjectArray)schedule_task(ctx,game,task,1,&ok):NULL;if(!ok||(*env)->ExceptionCheck(env))return game_call_error(L,"scoreboard snapshot unavailable");if(!result){lua_pushnil(L);return 1;}
    lua_createtable(L,0,4);
    for(int group=0;group<3;group++){
        jobjectArray rows=(jobjectArray)(*env)->GetObjectArrayElement(env,result,group);jsize count=(*env)->GetArrayLength(env,rows);if(count>(group==2?19:128))return luaL_error(L,"scoreboard collection limit exceeded");lua_createtable(L,count,0);
        for(jsize i=0;i<count;i++){
            jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,rows,i);
            if(group==0){const char* names[]={"name","display_name"};board_fields(L,row,names,"ss");jobjectArray scores=(jobjectArray)(*env)->GetObjectArrayElement(env,row,2);board_scores(L,scores);lua_setfield(L,-2,"scores");(*env)->DeleteLocalRef(env,scores);}
            else if(group==1){const char* names[]={"name","display_name","prefix","suffix","color","color_index","friendly_fire","see_invisible"};board_fields(L,row,names,"sssssnbb");jobjectArray members=(jobjectArray)(*env)->GetObjectArrayElement(env,row,8);jsize total=(*env)->GetArrayLength(env,members);if(total>4096)return luaL_error(L,"team member limit exceeded");lua_createtable(L,total,0);for(jsize k=0;k<total;k++){jstring value=(jstring)(*env)->GetObjectArrayElement(env,members,k);java_text(L,value);lua_rawseti(L,-2,k+1);(*env)->DeleteLocalRef(env,value);}lua_setfield(L,-2,"members");(*env)->DeleteLocalRef(env,members);}
            else{const char* names[]={"slot","objective"};board_fields(L,row,names,"ns");}
            lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,row);
        }
        lua_setfield(L,-2,group==0?"objectives":group==1?"teams":"displays");(*env)->DeleteLocalRef(env,rows);
    }
    jobjectArray sidebar=(jobjectArray)(*env)->GetObjectArrayElement(env,result,3);
    if(sidebar){const char* names[]={"slot","objective","title"};board_fields(L,sidebar,names,"nss");jobjectArray rows=(jobjectArray)(*env)->GetObjectArrayElement(env,sidebar,3);board_scores(L,rows);lua_setfield(L,-2,"lines");lua_setfield(L,-2,"sidebar");(*env)->DeleteLocalRef(env,rows);(*env)->DeleteLocalRef(env,sidebar);}return 1;
}
static void chat_close_context(run_context* ctx){if(ctx)dispose_packet_bridge(ctx,&ctx->chat_bridge);}
static int chat_open(lua_State* L){
    run_context* ctx=context(L);if(ctx->chat_bridge){lua_pushboolean(L,1);return 1;}ctx->chat_bridge=new_packet_bridge(L);JNIEnv* env=ctx->env;jint id=2;jintArray ids=(*env)->NewIntArray(env,1);if(ids)(*env)->SetIntArrayRegion(env,ids,0,1,&id);
    jmethodID configure=bridge_method(env,ctx->chat_bridge,"configure","(I[IZ)V");if(configure&&ids)(*env)->CallVoidMethod(env,ctx->chat_bridge,configure,1,ids,JNI_TRUE);
    if(!configure||!ids||(*env)->ExceptionCheck(env)){capture_java_exception(ctx);chat_close_context(ctx);return game_call_error(L,"incoming chat capture unavailable");}lua_pushboolean(L,1);return 1;
}
static void chat_text(lua_State* L,jstring value){
    JNIEnv* env=context(L)->env;jsize length=(*env)->GetStringLength(env,value);if(length>65536)luaL_error(L,"chat text limit exceeded");wchar_t* text=lua_newuserdata(L,(size_t)(length?length:1)*sizeof(wchar_t));if(length)(*env)->GetStringRegion(env,value,0,length,(jchar*)text);network_wide(L,text,(size_t)length);lua_remove(L,-2);
}
static int chat_poll(lua_State* L){
    run_context* ctx=context(L);if(!ctx->chat_bridge)return luaL_error(L,"chat capture is closed");JNIEnv* env=ctx->env;
    jclass type=bundled_game_class(ctx,"catfood.runtime.v47.ChatQuery","catfood/runtime/v47/ChatQuery",catfood_chat_query,sizeof(catfood_chat_query));jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/Object;)V"):NULL;jobject game=minecraft_instance(ctx),task=init&&game?(*env)->NewObject(env,type,init,game,ctx->chat_bridge):NULL;
    int ok=0;jobjectArray result=task?(jobjectArray)schedule_task(ctx,game,task,1,&ok):NULL;if(!ok||!result||(*env)->ExceptionCheck(env))return game_call_error(L,"chat messages unavailable");
    jobjectArray rows=(jobjectArray)(*env)->GetObjectArrayElement(env,result,0);jsize count=(*env)->GetArrayLength(env,rows);if(count>16)return luaL_error(L,"chat batch limit exceeded");lua_createtable(L,count,0);
    const char* names[]={"text","formatted_text","json","position","sequence","time","generation"};
    for(jsize i=0;i<count;i++){jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,rows,i);lua_createtable(L,0,9);for(int k=0;k<7;k++){jobject value=(*env)->GetObjectArrayElement(env,row,k);if(k<3)chat_text(L,(jstring)value);else lua_pushnumber(L,java_number(env,value));lua_setfield(L,-2,names[k]);(*env)->DeleteLocalRef(env,value);}lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,row);}
    jobject dropped=(*env)->GetObjectArrayElement(env,result,1);lua_pushnumber(L,java_number(env,dropped));jobject skipped=(*env)->GetObjectArrayElement(env,result,2);lua_pushnumber(L,java_number(env,skipped));return 3;
}
static int chat_close(lua_State* L){chat_close_context(context(L));return 0;}
static void connection_fields(lua_State* L,jobjectArray row,const char** names,const char* types){
    JNIEnv* env=context(L)->env;lua_createtable(L,0,(int)strlen(types));
    for(int i=0;types[i];i++){
        jobject value=(*env)->GetObjectArrayElement(env,row,i);if(!value)continue;
        if(types[i]=='n')lua_pushnumber(L,java_number(env,value));else if(types[i]=='b')lua_pushboolean(L,java_boolean(env,value));else chat_text(L,(jstring)value);
        lua_setfield(L,-2,names[i]);(*env)->DeleteLocalRef(env,value);
    }
}
static int connection_snapshot(lua_State* L,int query){
    run_context* ctx=context(L);if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft connection unavailable");JNIEnv* env=ctx->env;
    jclass type=bundled_game_class(ctx,"catfood.runtime.v48.ConnectionQuery","catfood/runtime/v48/ConnectionQuery",catfood_connection_query,sizeof(catfood_connection_query));
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;I)V"):NULL;jobject game=minecraft_instance(ctx),task=init&&game?(*env)->NewObject(env,type,init,game,(jint)query):NULL;
    int ok=0;jobjectArray result=task?(jobjectArray)schedule_task(ctx,game,task,1,&ok):NULL;if(!ok||(*env)->ExceptionCheck(env))return game_call_error(L,"connection snapshot unavailable");
    if(!result){lua_pushnil(L);return 1;}
    if(query){const char* names[]={"singleplayer","address","name","brand"};connection_fields(L,result,names,"bsss");}
    else{
        jsize count=(*env)->GetArrayLength(env,result);if(count>4096)return luaL_error(L,"tab-list limit exceeded");lua_createtable(L,count,0);
        const char* names[]={"uuid","name","display_name","ping","game_mode","game_mode_id"};
        for(jsize i=0;i<count;i++){jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,result,i);connection_fields(L,row,names,"sssnsn");lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,row);}
    }
    return 1;
}
static int tab_list(lua_State* L){return connection_snapshot(L,0);}
static int server_info(lua_State* L){return connection_snapshot(L,1);}
static int recipe_snapshot(lua_State* L){
    run_context* ctx=context(L);if(!ctx->env||!ctx->minecraft)return luaL_error(L,"Minecraft recipes unavailable");JNIEnv* env=ctx->env;
    jstring filter;
    if(lua_isnoneornil(L,1))filter=(*env)->NewStringUTF(env,"");else{
        filter=resource_string(L,1);size_t length=0;const char* name=lua_tolstring(L,1,&length);const char* colon=memchr(name,':',length);
        if(length&&(!colon||colon==name||colon==name+length-1))return luaL_error(L,"recipe output must be a namespaced identifier");
    }
    if(!lua_isnoneornil(L,2))luaL_checktype(L,2,LUA_TNUMBER);if(!lua_isnoneornil(L,3))luaL_checktype(L,3,LUA_TNUMBER);
    int limit=lua_isnoneornil(L,2)?64:(int)bounded_integer_argument(L,2,128,0),offset=lua_isnoneornil(L,3)?0:(int)bounded_integer_argument(L,3,65536,0);
    if(limit<1)return luaL_error(L,"recipe limit must be from 1 to 128");
    item_data_type(L);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v49.RecipeQuery","catfood/runtime/v49/RecipeQuery",catfood_recipe_query,sizeof(catfood_recipe_query));
    jmethodID init=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/String;II)V"):NULL;jobject game=minecraft_instance(ctx),task=init&&game?(*env)->NewObject(env,type,init,game,filter,(jint)limit,(jint)offset):NULL;
    int ok=0;jobjectArray result=task?(jobjectArray)schedule_task(ctx,game,task,1,&ok):NULL;if(!ok||!result||(*env)->ExceptionCheck(env))return game_call_error(L,"recipe snapshot unavailable");
    jobjectArray rows=(jobjectArray)(*env)->GetObjectArrayElement(env,result,0);jsize count=(*env)->GetArrayLength(env,rows);if(count>128)return luaL_error(L,"recipe page limit exceeded");lua_createtable(L,count,0);
    const char* names[]={"index","class_name","kind","supported","reason","output","width","height","mirrored"};
    for(jsize i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,rows,i);connection_fields(L,row,names,"nssbs");
        jobjectArray output=(jobjectArray)(*env)->GetObjectArrayElement(env,row,5);push_snapshot_item(L,env,output);lua_setfield(L,-2,"output");if(output)(*env)->DeleteLocalRef(env,output);
        for(int j=6;j<9;j++){jobject value=(*env)->GetObjectArrayElement(env,row,j);if(value){if(j==8)lua_pushboolean(L,java_boolean(env,value));else lua_pushnumber(L,java_number(env,value));lua_setfield(L,-2,names[j]);(*env)->DeleteLocalRef(env,value);}}
        jobjectArray ingredients=(jobjectArray)(*env)->GetObjectArrayElement(env,row,9);
        if(ingredients){
            jsize total=(*env)->GetArrayLength(env,ingredients);if(total>9)return luaL_error(L,"recipe ingredient limit exceeded");lua_createtable(L,total,0);
            for(jsize j=0;j<total;j++){
                jobjectArray ingredient=(jobjectArray)(*env)->GetObjectArrayElement(env,ingredients,j);const char* fields[]={"slot"};connection_fields(L,ingredient,fields,"n");lua_pushinteger(L,1);lua_setfield(L,-2,"count");
                jobjectArray options=(jobjectArray)(*env)->GetObjectArrayElement(env,ingredient,1);jsize choices=(*env)->GetArrayLength(env,options);if(choices>256)return luaL_error(L,"recipe alternatives limit exceeded");lua_createtable(L,choices,0);
                for(jsize k=0;k<choices;k++){jobjectArray option=(jobjectArray)(*env)->GetObjectArrayElement(env,options,k);const char* labels[]={"registry_name","id","damage","wildcard"};connection_fields(L,option,labels,"snnb");lua_rawseti(L,-2,k+1);(*env)->DeleteLocalRef(env,option);}
                lua_setfield(L,-2,"options");lua_rawseti(L,-2,j+1);(*env)->DeleteLocalRef(env,options);(*env)->DeleteLocalRef(env,ingredient);
            }
            lua_setfield(L,-2,"ingredients");(*env)->DeleteLocalRef(env,ingredients);
        }
        lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,row);
    }
    jobject total=(*env)->GetObjectArrayElement(env,result,1);lua_pushnumber(L,java_number(env,total));return 2;
}
static void initialize_world_data(lua_State* L){
    static const luaL_Reg functions[]={{"open",chat_open},{"poll",chat_poll},{"close",chat_close},{NULL,NULL}};lua_newtable(L);for(const luaL_Reg* f=functions;f->name;f++){lua_pushcfunction(L,f->func);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,f->name);}lua_setglobal(L,"__catfood_chat");
}
