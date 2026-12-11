#define WIN32_LEAN_AND_MEAN
#include "network.h"
#include <windows.h>
#include <jni.h>
#include <lua.h>
#include <lauxlib.h>
#include <lualib.h>
#include <luajit.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "bootstrap_bytes.h"
#include "network_bytes.h"
#include "workspace_bytes.h"
#include "packets_bytes.h"
#include "packet_bridge_bytes.h"
#include "registry_query_bytes.h"
#include "sound_bridge_bytes.h"
#include "resources_bytes.h"
#include "input_bytes.h"
#include "input_bridge_bytes.h"
#include "scoreboard_query_bytes.h"
#include "chat_query_bytes.h"
#include "world_data_bytes.h"
#include "connection_query_bytes.h"
#include "display_query_bytes.h"
#include "raycast_query_bytes.h"
#include "item_icon_query_bytes.h"
#include "gui_capture_bytes.h"
#include "font_resources_bytes.h"
#include "font_query_bytes.h"
#include "recipe_query_bytes.h"
#include "compression_bytes.h"
#include "player_status_bridge_bytes.h"
#include "events_bytes.h"
#include "client_task_bytes.h"
#include "client_query_bytes.h"
#include "mob_query_bytes.h"
#include "mob_snapshot_bytes.h"
#include "effects_query_bytes.h"
#include "target_entity_bytes.h"
#include "container_query_bytes.h"
#include "world_query_bytes.h"
#include "player_snapshot_bytes.h"
#include "container_action_bytes.h"
#include "cursor_query_bytes.h"
#include "item_identity_bytes.h"
#include "container_close_bytes.h"
#include "interaction_bytes.h"
#include "screen_query_bytes.h"
#include "item_nbt_bytes.h"
#include "nbt_copy_bytes.h"
#include "block_entity_bytes.h"
#include "block_entities_bytes.h"
#include "inventory_snapshot_bytes.h"
#include "local_player_bytes.h"
#include "client_snapshot_bytes.h"
#include "rotation_action_bytes.h"
#include "block_query_bytes.h"
#include "blocks_query_bytes.h"
#include "target_block_query_bytes.h"
#include "environment_query_bytes.h"
#include "gui_action_bytes.h"
#include "gui_keys_bytes.h"
#include "item_data_bytes.h"
#include "projection_math_bytes.h"
#include "camera_snapshot_bytes.h"
#include "projection_query_bytes.h"
#include "entity_types_bytes.h"
#include "more_interaction_bytes.h"
#include "mob_overlay.h"

__declspec(dllexport) unsigned long long catfood_image_base=0;
__declspec(dllexport) unsigned long long catfood_owned_imports[64]={0};
__declspec(dllexport) unsigned char catfood_session_key[32]={0};
extern void* catfood_tls_attach(HMODULE image);
extern void catfood_tls_detach(HMODULE image,void* block);
extern int catfood_register_unwind(HMODULE image);

#define SOURCE_LIMIT (1024u*1024u)
#define OUTPUT_LIMIT (64u*1024u)
#define MEMORY_LIMIT (8u*1024u*1024u)
#define CATFOOD_API_VERSION 78
#define CATFOOD_RUNTIME_VERSION "0.78.0"
#define CALLBACK_LIMIT 32
#define TASK_LIMIT 32
#define MOUSE_KEY_BASE 256
#define INPUT_KEY_LIMIT (MOUSE_KEY_BASE+16)
#define PROFILE_SITES 32
#define PROFILE_SOURCE 80
typedef struct profile_site {unsigned char kind;unsigned line,calls,errors;char source[PROFILE_SOURCE+1];double total_ms,max_ms;} profile_site;
typedef struct script_profile {size_t peak;unsigned calls,denials;double total_ms,max_ms;unsigned sites;profile_site site[PROFILE_SITES+1];} script_profile;

typedef struct script_callback { int ref,key,down;unsigned profile_index,token;ULONGLONG due,interval; } script_callback;
typedef struct script_task { lua_State* thread;int ref,arguments,waiting,cancelled;unsigned profile_index,token;ULONGLONG due,wait_started; } script_task;
typedef jint (JNICALL *get_vms_fn)(JavaVM**,jsize,jsize*);
typedef struct run_context {
    size_t allocated,memory_limit;
    script_profile profile;
    char output[OUTPUT_LIMIT];
    size_t output_length;
    int output_truncated;
    ULONGLONG started;
    int ticks;
    int exhausted;
    char game_error[1024];
    volatile LONG* stop_flag;
    int managed,keys_armed,tick_seen,last_tick,active_ref,active_tick;
    unsigned callback_serial;
    script_callback callbacks[CALLBACK_LIMIT];
    int active_task;
    unsigned task_serial,task_cursor;
    script_task tasks[TASK_LIMIT];
    jweak observed_world;
    int had_world;
    const char* source;
    size_t source_length;
    JNIEnv* env;
    jclass minecraft;
    mob_overlay* overlay;
    mob_overlay* drawing;
    net_state* network;
    wchar_t storage_root[1025];
    char document_id[101];
    volatile LONG image_count;
    volatile LONG icon_count;
    ULONGLONG icon_window;
    unsigned icon_requests;
    int font_cache_ref;
    volatile LONG font_image_count;
    ULONGLONG font_stamp,font_window;
    unsigned font_requests;
    jobject packet_bridge;
    jobject sound_bridge;
    jobject input_bridge;
    jobject chat_bridge;
    jobject status_bridge;
} run_context;
static char context_registry_key;
static char task_registry_key;
static int owned_task(lua_State* L,int index) {
    if(!lua_isthread(L,index))return 0;
    lua_pushlightuserdata(L,&task_registry_key);lua_rawget(L,LUA_REGISTRYINDEX);
    int owned=0;if(lua_istable(L,-1)){lua_pushvalue(L,index);lua_rawget(L,-2);owned=lua_toboolean(L,-1);lua_pop(L,1);}
    lua_pop(L,1);return owned;
}
static int stopped(run_context* ctx) { return ctx->stop_flag&&InterlockedCompareExchange(ctx->stop_flag,0,0); }

static void* limited_alloc(void* user,void* old,size_t old_size,size_t new_size) {
    run_context* ctx=(run_context*)user;
    if(!old)old_size=0; /* Lua can pass a type tag rather than a size for new objects. */
    if(!new_size){free(old);ctx->allocated-=old_size;return NULL;}
    size_t limit=ctx->memory_limit?ctx->memory_limit:MEMORY_LIMIT;
    if(new_size>old_size&&(ctx->allocated>limit||new_size-old_size>limit-ctx->allocated)){if(ctx->profile.denials<UINT32_MAX)ctx->profile.denials++;return NULL;}
    void* result=realloc(old,new_size);
    if(result){ctx->allocated=ctx->allocated-old_size+new_size;if(ctx->allocated>ctx->profile.peak)ctx->profile.peak=ctx->allocated;}
    return result;
}
static run_context* context(lua_State* L) {
    lua_pushlightuserdata(L,&context_registry_key);
    lua_rawget(L,LUA_REGISTRYINDEX);
    run_context* ctx=(run_context*)lua_touserdata(L,-1);
    lua_pop(L,1);
    return ctx;
}
#include "profiling.h"
static void capture_java_exception(run_context* ctx) {
    JNIEnv* env=ctx->env;
    jthrowable error=(*env)->ExceptionOccurred(env);
    if(!error)return;
    (*env)->ExceptionClear(env);
    strcpy_s(ctx->game_error,sizeof(ctx->game_error),"Java exception");
    jclass throwable=(*env)->FindClass(env,"java/lang/Throwable");
    jmethodID cause=throwable?(*env)->GetMethodID(env,throwable,"getCause","()Ljava/lang/Throwable;"):NULL;
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);cause=NULL;}
    for(int depth=0;cause&&depth<8;depth++){
        jthrowable next=(jthrowable)(*env)->CallObjectMethod(env,error,cause);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);break;}
        if(!next)break;
        if((*env)->IsSameObject(env,error,next)){(*env)->DeleteLocalRef(env,next);break;}
        (*env)->DeleteLocalRef(env,error);error=next;
    }
    if(throwable)(*env)->DeleteLocalRef(env,throwable);
    jclass type=(*env)->GetObjectClass(env,error);
    jmethodID to_string=type?(*env)->GetMethodID(env,type,"toString","()Ljava/lang/String;"):NULL;
    jstring text=to_string?(jstring)(*env)->CallObjectMethod(env,error,to_string):NULL;
    if(text&&!(*env)->ExceptionCheck(env)){
        jsize length=(*env)->GetStringLength(env,text),count=length>255?255:length;
        wchar_t characters[256];char converted[1024];
        (*env)->GetStringRegion(env,text,0,count,(jchar*)characters);
        if(!(*env)->ExceptionCheck(env)){
            if(count&&count<length&&characters[count-1]>=0xD800&&characters[count-1]<=0xDBFF)count--;
            int size=count?WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,characters,count,converted,sizeof(converted)-4,NULL,NULL):0;
            if(size){converted[size]=0;strcpy_s(ctx->game_error,sizeof(ctx->game_error),converted);if(count<length)strcat_s(ctx->game_error,sizeof(ctx->game_error),"...");}
        }
    }
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(text)(*env)->DeleteLocalRef(env,text);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,error);
}
static int game_call_error(lua_State* L,const char* message) {
    run_context* ctx=context(L);
    return luaL_error(L,"%s%s%s",message,ctx->game_error[0]?": ":"",ctx->game_error);
}
static void append(run_context* ctx,const char* text,size_t length) {
    size_t limit=ctx->managed?OUTPUT_LIMIT-128:OUTPUT_LIMIT-1;
    size_t room=limit-ctx->output_length;
    if(length>room){length=room;ctx->output_truncated=1;}
    if(length){memcpy(ctx->output+ctx->output_length,text,length);ctx->output_length+=length;ctx->output[ctx->output_length]=0;}
}
static int catfood_print(lua_State* L) {
    run_context* ctx=context(L);
    int count=lua_gettop(L);
    for(int i=1;i<=count;i++){
        size_t length=0;
        lua_getglobal(L,"tostring");lua_pushvalue(L,i);lua_call(L,1,1);
        const char* value=lua_tolstring(L,-1,&length);
        if(!value)return luaL_error(L,"tostring must return a string for print");
        if(i>1)append(ctx,"\t",1);
        append(ctx,value,length);
        lua_pop(L,1);
    }
    append(ctx,"\n",1);
    return 0;
}
static void execution_hook(lua_State* L,lua_Debug* ar) {
    (void)ar;
    run_context* ctx=context(L);
    if(stopped(ctx)){ctx->exhausted=1;luaL_error(L,"script unloaded");}
    ctx->ticks+=1000;
    if(ctx->ticks>200000 || GetTickCount64()-ctx->started>1000){ctx->exhausted=1;luaL_error(L,"script execution limit reached");}
}
static int bounded_protected_call(lua_State* L) {
    run_context* ctx=context(L);
    if(owned_task(L,1))return luaL_error(L,"executor tasks are resumed by the scheduler");
    int arguments=lua_gettop(L);
    lua_pushvalue(L,lua_upvalueindex(1));lua_insert(L,1);
    lua_call(L,arguments,LUA_MULTRET);
    if(ctx->exhausted||stopped(ctx))return luaL_error(L,stopped(ctx)?"script unloaded":"script execution limit reached");
    return lua_gettop(L);
}
static int check_budget(lua_State* L) {
    run_context* ctx=context(L);
    if(ctx->exhausted||stopped(ctx))return luaL_error(L,stopped(ctx)?"script unloaded":"script execution limit reached");
    return 0;
}
static void wrap_protected_call(lua_State* L,const char* name) {
    lua_getfield(L,-1,name);lua_pushcclosure(L,bounded_protected_call,1);lua_setfield(L,-2,name);
}
static int text_load(lua_State* L) {
    if(lua_gettop(L)<3)lua_settop(L,3);
    lua_pushliteral(L,"t");lua_replace(L,3);
    int arguments=lua_gettop(L);
    lua_pushvalue(L,lua_upvalueindex(1));lua_insert(L,1);
    lua_call(L,arguments,LUA_MULTRET);
    return lua_gettop(L);
}
static jclass find_game_class(JNIEnv* env) {
    jclass thread=(*env)->FindClass(env,"java/lang/Thread");
    jclass map_type=(*env)->FindClass(env,"java/util/Map");
    jclass set_type=(*env)->FindClass(env,"java/util/Set");
    jclass loader_type=(*env)->FindClass(env,"java/lang/ClassLoader");
    if(!thread||!map_type||!set_type||!loader_type)goto fail;
    jmethodID all=(*env)->GetStaticMethodID(env,thread,"getAllStackTraces","()Ljava/util/Map;");
    jmethodID keys=(*env)->GetMethodID(env,map_type,"keySet","()Ljava/util/Set;");
    jmethodID array_id=(*env)->GetMethodID(env,set_type,"toArray","()[Ljava/lang/Object;");
    jmethodID get_loader=(*env)->GetMethodID(env,thread,"getContextClassLoader","()Ljava/lang/ClassLoader;");
    jmethodID load=(*env)->GetMethodID(env,loader_type,"loadClass","(Ljava/lang/String;)Ljava/lang/Class;");
    if(!all||!keys||!array_id||!get_loader||!load)goto fail;
    jobject map=(*env)->CallStaticObjectMethod(env,thread,all);
    jobject set=map?(*env)->CallObjectMethod(env,map,keys):NULL;
    jobjectArray threads=set?(jobjectArray)(*env)->CallObjectMethod(env,set,array_id):NULL;
    jstring obfuscated=(*env)->NewStringUTF(env,"ave");
    jstring named=(*env)->NewStringUTF(env,"net.minecraft.client.Minecraft");
    jclass result=NULL;
    if(threads&&obfuscated&&named){
        jsize count=(*env)->GetArrayLength(env,threads);
        /* OneClient's named class can coexist with a vanilla alias. Prefer its
         * distinct singleton field before falling back to Lunar/vanilla. */
        for(int pass=0;pass<3&&!result;pass++)for(jsize i=0;i<count&&!result;i++){
            jobject item=(*env)->GetObjectArrayElement(env,threads,i);
            jobject loader=item?(*env)->CallObjectMethod(env,item,get_loader):NULL;
            if(loader)result=(jclass)(*env)->CallObjectMethod(env,loader,load,pass==1?obfuscated:named);
            if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);result=NULL;}
            if(result&&pass==0){
                jfieldID marker=(*env)->GetStaticFieldID(env,result,"f_33079084","Lnet/minecraft/client/Minecraft;");
                if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
                if(!marker){(*env)->DeleteLocalRef(env,result);result=NULL;}
            }
            if(loader)(*env)->DeleteLocalRef(env,loader);
            if(item)(*env)->DeleteLocalRef(env,item);
        }
    }
    if(obfuscated)(*env)->DeleteLocalRef(env,obfuscated);
    if(named)(*env)->DeleteLocalRef(env,named);
    if(threads)(*env)->DeleteLocalRef(env,threads);
    if(set)(*env)->DeleteLocalRef(env,set);
    if(map)(*env)->DeleteLocalRef(env,map);
    (*env)->DeleteLocalRef(env,loader_type);(*env)->DeleteLocalRef(env,set_type);
    (*env)->DeleteLocalRef(env,map_type);(*env)->DeleteLocalRef(env,thread);
    return result;
fail:
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    return NULL;
}
static jobject minecraft_instance(run_context* ctx) {
    JNIEnv* env=ctx->env;
    jclass type=ctx->minecraft;
    if(!type)return NULL;
    jmethodID getter=(*env)->GetStaticMethodID(env,type,"A","()Lave;");
    if(!getter){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        getter=(*env)->GetStaticMethodID(env,type,"getMinecraft","()Lnet/minecraft/client/Minecraft;");}
    if(!getter){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        getter=(*env)->GetStaticMethodID(env,type,"m_20213497","()Lnet/minecraft/client/Minecraft;");}
    jobject game=getter?(*env)->CallStaticObjectMethod(env,type,getter):NULL;
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);game=NULL;}
    return game;
}
static jfieldID local_player_field(JNIEnv* env,jclass type) {
    jfieldID field=(*env)->GetFieldID(env,type,"h","Lbew;");
    if(!field){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        field=(*env)->GetFieldID(env,type,"thePlayer","Lnet/minecraft/client/entity/EntityPlayerSP;");}
    if(!field){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        field=(*env)->GetFieldID(env,type,"f_28396371","Lnet/minecraft/unmapped/C_57778754;");}
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);field=NULL;}
    return field;
}
static jobject player(run_context* ctx) {
    JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return NULL;
    jfieldID field=local_player_field(env,ctx->minecraft);
    jobject game=field?minecraft_instance(ctx):NULL;
    jobject result=game?(*env)->GetObjectField(env,game,field):NULL;
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);result=NULL;}
    if(game)(*env)->DeleteLocalRef(env,game);
    return result;
}
static int push_java_string(lua_State* L,JNIEnv* env,jstring value);
static int player_name(lua_State* L) {
    run_context* ctx=context(L);
    JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    jmethodID method=type?(*env)->GetMethodID(env,type,"e_","()Ljava/lang/String;"):NULL;
    if(!method){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        method=type?(*env)->GetMethodID(env,type,"getName","()Ljava/lang/String;"):NULL;}
    if(!method){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        method=type?(*env)->GetMethodID(env,type,"m_98997855","()Ljava/lang/String;"):NULL;}
    jstring value=method?(jstring)(*env)->CallObjectMethod(env,object,method):NULL;
    int ok=value&&!(*env)->ExceptionCheck(env)&&push_java_string(L,env,value);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(value)(*env)->DeleteLocalRef(env,value);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not read player name");
    return 1;
}
static int in_world(lua_State* L) {
    run_context* ctx=context(L);
    jobject object=ctx->env?player(ctx):NULL;
    lua_pushboolean(L,object!=NULL);
    if(object)(*ctx->env)->DeleteLocalRef(ctx->env,object);
    return 1;
}
static jfieldID player_field(JNIEnv* env,jclass type,const char* obfuscated,const char* named,const char* oneclient,const char* signature) {
    const char* names[]={obfuscated,named,oneclient};
    for(int i=0;i<3;i++){
        jfieldID field=(*env)->GetFieldID(env,type,names[i],signature);
        if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        else if(field)return field;
    }
    return NULL;
}
static int player_coordinates(lua_State* L,const char* fields[][3],const char** keys,int count,const char* signature) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    double values[3]={0};int ok=type!=NULL;
    for(int i=0;i<count&&ok;i++){
        jfieldID field=player_field(env,type,fields[i][0],fields[i][1],fields[i][2],signature);
        if(!field){ok=0;break;}
        values[i]=signature[0]=='D'?(*env)->GetDoubleField(env,object,field):(*env)->GetFloatField(env,object,field);
        if((*env)->ExceptionCheck(env))ok=0;
    }
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not resolve player coordinate mappings");
    lua_createtable(L,0,count);
    for(int i=0;i<count;i++){lua_pushnumber(L,values[i]);lua_setfield(L,-2,keys[i]);}
    return 1;
}
static int player_position(lua_State* L) {
    const char* fields[][3]={{"s","posX","f_78826675"},{"t","posY","f_31030949"},{"u","posZ","f_97691941"}};
    const char* keys[]={"x","y","z"};
    return player_coordinates(L,fields,keys,3,"D");
}
static int player_velocity(lua_State* L) {
    const char* fields[][3]={{"v","motionX","f_24826402"},{"w","motionY","f_35148123"},{"x","motionZ","f_21201587"}};
    const char* keys[]={"x","y","z"};
    return player_coordinates(L,fields,keys,3,"D");
}
static int player_rotation(lua_State* L) {
    const char* fields[][3]={{"y","rotationYaw","f_80130373"},{"z","rotationPitch","f_03549461"}};
    const char* keys[]={"yaw","pitch"};
    return player_coordinates(L,fields,keys,2,"F");
}
static int player_on_ground(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    jfieldID field=type?player_field(env,type,"C","onGround","f_47825615","Z"):NULL;
    jboolean value=field?(*env)->GetBooleanField(env,object,field):JNI_FALSE;
    int ok=field&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not resolve on-ground mapping");
    lua_pushboolean(L,value);return 1;
}
static int player_food_read(lua_State* L,int saturation) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={"cl","getFoodStats","m_78327552"};
    const char* signatures[]={"()Lxg;","()Lnet/minecraft/util/FoodStats;","()Lnet/minecraft/unmapped/C_21828899;"};
    jmethodID getter=NULL;
    for(int i=0;type&&i<3&&!getter;i++){
        getter=(*env)->GetMethodID(env,type,names[i],signatures[i]);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);getter=NULL;}
    }
    jobject food=getter?(*env)->CallObjectMethod(env,object,getter):NULL;
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);food=NULL;}
    jclass food_type=food?(*env)->GetObjectClass(env,food):NULL;
    const char* levels[]={saturation?"e":"a",saturation?"getSaturationLevel":"getFoodLevel",saturation?"m_46919241":"m_29515665"};jmethodID level=NULL;
    for(int i=0;food_type&&i<3&&!level;i++){
        level=(*env)->GetMethodID(env,food_type,levels[i],saturation?"()F":"()I");
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);level=NULL;}
    }
    lua_Number value=0;
    if(level)value=saturation?(*env)->CallFloatMethod(env,food,level):(*env)->CallIntMethod(env,food,level);
    int ok=level&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(food_type)(*env)->DeleteLocalRef(env,food_type);
    if(food)(*env)->DeleteLocalRef(env,food);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not read player %s",saturation?"saturation":"food level");
    if(saturation)lua_pushnumber(L,value);else lua_pushinteger(L,(lua_Integer)value);return 1;
}
static int player_food_level(lua_State* L) { return player_food_read(L,0); }
static int player_saturation(lua_State* L) { return player_food_read(L,1); }
static jmethodID alias_method(JNIEnv* env,jclass type,const char** names,const char** signatures) {
    for(int i=0;type&&i<3;i++){
        jmethodID method=(*env)->GetMethodID(env,type,names[i],signatures[i]);
        if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        else if(method)return method;
    }
    return NULL;
}
static int player_scalar_field(lua_State* L,const char* obfuscated,const char* named,const char* oneclient,const char* signature) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    jfieldID field=type?player_field(env,type,obfuscated,named,oneclient,signature):NULL;
    lua_Number value=0;
    if(field)value=signature[0]=='F'?(*env)->GetFloatField(env,object,field):(*env)->GetIntField(env,object,field);
    int ok=field&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not read player field: %s",named);
    if(signature[0]=='F')lua_pushnumber(L,value);else lua_pushinteger(L,(lua_Integer)value);return 1;
}
static int player_dimension(lua_State* L) { return player_scalar_field(L,"am","dimension","f_11819711","I"); }
static int player_ticks_existed(lua_State* L) { return player_scalar_field(L,"W","ticksExisted","f_41909716","I"); }
static int player_hurt_time(lua_State* L) { return player_scalar_field(L,"au","hurtTime","f_51635995","I"); }
static int player_fall_distance(lua_State* L) { return player_scalar_field(L,"O","fallDistance","f_80036488","F"); }
static int player_capability(lua_State* L,const char* obfuscated,const char* named,const char* oneclient) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={"bA","capabilities","f_77844715"};
    const char* signatures[]={"Lwl;","Lnet/minecraft/entity/player/PlayerCapabilities;","Lnet/minecraft/unmapped/C_81721916;"};
    jfieldID field=NULL;
    for(int i=0;type&&i<3&&!field;i++){
        field=(*env)->GetFieldID(env,type,names[i],signatures[i]);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);field=NULL;}
    }
    jobject capabilities=field?(*env)->GetObjectField(env,object,field):NULL;
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);capabilities=NULL;}
    jclass caps_type=capabilities?(*env)->GetObjectClass(env,capabilities):NULL;
    jfieldID flag=caps_type?player_field(env,caps_type,obfuscated,named,oneclient,"Z"):NULL;
    jboolean value=flag?(*env)->GetBooleanField(env,capabilities,flag):JNI_FALSE;
    int ok=flag&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(caps_type)(*env)->DeleteLocalRef(env,caps_type);
    if(capabilities)(*env)->DeleteLocalRef(env,capabilities);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not read player capability: %s",named);
    lua_pushboolean(L,value);return 1;
}
static int player_creative(lua_State* L) { return player_capability(L,"d","isCreativeMode","f_63336874"); }
static int player_flying(lua_State* L) { return player_capability(L,"b","isFlying","f_86452611"); }
static int player_allow_flying(lua_State* L) { return player_capability(L,"c","allowFlying","f_77637162"); }
static int player_state_method(lua_State* L,const char* obfuscated,const char* named,const char* oneclient,const char* signature) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={obfuscated,named,oneclient};
    const char* signatures[]={signature,signature,signature};
    jmethodID method=alias_method(env,type,names,signatures);
    int boolean=signature[2]=='Z',floating=signature[2]=='F';jint value=0;jfloat number=0;
    if(method){
        if(floating)number=(*env)->CallFloatMethod(env,object,method);
        else value=boolean?(*env)->CallBooleanMethod(env,object,method):(*env)->CallIntMethod(env,object,method);
    }
    int ok=method&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not read player state: %s",named);
    if(floating)lua_pushnumber(L,number);else if(boolean)lua_pushboolean(L,value);else lua_pushinteger(L,value);
    return 1;
}
static int player_sprinting(lua_State* L) { return player_state_method(L,"aw","isSprinting","m_27780286","()Z"); }
static int player_sneaking(lua_State* L) { return player_state_method(L,"av","isSneaking","m_40164672","()Z"); }
static int player_armor(lua_State* L) { return player_state_method(L,"br","getTotalArmorValue","m_75145386","()I"); }
static int player_max_health(lua_State* L) { return player_state_method(L,"bu","getMaxHealth","m_42484344","()F"); }
static int player_eye_height(lua_State* L) { return player_state_method(L,"aS","getEyeHeight","m_75246573","()F"); }
static int player_alive(lua_State* L) { return player_state_method(L,"ai","isEntityAlive","m_48190713","()Z"); }
static int player_in_water(lua_State* L) { return player_state_method(L,"V","isInWater","m_26067036","()Z"); }
static int player_in_lava(lua_State* L) { return player_state_method(L,"ab","isInLava","m_16897760","()Z"); }
static int player_burning(lua_State* L) { return player_state_method(L,"at","isBurning","m_52552341","()Z"); }
static int player_air(lua_State* L) { return player_state_method(L,"az","getAir","m_57296419","()I"); }
static int player_absorption(lua_State* L) { return player_state_method(L,"bN","getAbsorptionAmount","m_25185826","()F"); }
static int player_using_item(lua_State* L) { return player_state_method(L,"bS","isUsingItem","m_14571956","()Z"); }
static int player_item_use_ticks(lua_State* L) { return player_state_method(L,"bT","getItemInUseDuration","m_42839784","()I"); }
static int player_item_use_remaining(lua_State* L) { return player_state_method(L,"bR","getItemInUseCount","m_91163182","()I"); }
static int player_sleeping(lua_State* L) { return player_state_method(L,"bJ","isPlayerSleeping","m_18110524","()Z"); }
static int player_uuid(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={"aK","getUniqueID","m_90846921"};
    const char* signatures[]={"()Ljava/util/UUID;","()Ljava/util/UUID;","()Ljava/util/UUID;"};
    jmethodID method=alias_method(env,type,names,signatures);
    jobject uuid=method?(*env)->CallObjectMethod(env,object,method):NULL;
    jclass uuid_type=NULL;jstring value=NULL;char text[37]={0};int ok=0;
    if(uuid&&!(*env)->ExceptionCheck(env)){
        uuid_type=(*env)->GetObjectClass(env,uuid);
        jmethodID to_string=uuid_type?(*env)->GetMethodID(env,uuid_type,"toString","()Ljava/lang/String;"):NULL;
        if(to_string)value=(jstring)(*env)->CallObjectMethod(env,uuid,to_string);
        if(value&&!(*env)->ExceptionCheck(env)&&(*env)->GetStringLength(env,value)==36){
            (*env)->GetStringUTFRegion(env,value,0,36,text);
            ok=!(*env)->ExceptionCheck(env);
        }
    }
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(value)(*env)->DeleteLocalRef(env,value);
    if(uuid_type)(*env)->DeleteLocalRef(env,uuid_type);
    if(uuid)(*env)->DeleteLocalRef(env,uuid);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not read player UUID");
    lua_pushlstring(L,text,36);return 1;
}
static int player_experience(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    jfieldID level=type?player_field(env,type,"bB","experienceLevel","f_48390255","I"):NULL;
    jfieldID total=type?player_field(env,type,"bC","experienceTotal","f_53417378","I"):NULL;
    jfieldID progress=type?player_field(env,type,"bD","experience","f_61630801","F"):NULL;
    jint level_value=0,total_value=0;jfloat progress_value=0;
    if(level&&total&&progress){
        level_value=(*env)->GetIntField(env,object,level);
        total_value=(*env)->GetIntField(env,object,total);
        progress_value=(*env)->GetFloatField(env,object,progress);
    }
    int ok=level&&total&&progress&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not resolve player experience mappings");
    lua_createtable(L,0,3);
    lua_pushinteger(L,level_value);lua_setfield(L,-2,"level");
    lua_pushinteger(L,total_value);lua_setfield(L,-2,"total");
    lua_pushnumber(L,progress_value);lua_setfield(L,-2,"progress");
    return 1;
}
static jfieldID player_world_field(JNIEnv* env,jclass type) {
    const char* names[]={"o","worldObj","f_94306729"};
    const char* signatures[]={"Ladm;","Lnet/minecraft/world/World;","Lnet/minecraft/unmapped/C_64041439;"};
    jfieldID field=NULL;
    for(int i=0;type&&i<3&&!field;i++){
        field=(*env)->GetFieldID(env,type,names[i],signatures[i]);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);field=NULL;}
    }
    return field;
}
static int world_read(lua_State* L,const char* obfuscated,const char* named,const char* oneclient,int boolean) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    jfieldID field=player_world_field(env,type);
    jobject world=field?(*env)->GetObjectField(env,object,field):NULL;
    int ok=field&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok){if(world)(*env)->DeleteLocalRef(env,world);return luaL_error(L,"could not resolve player world mapping");}
    if(!world){lua_pushnil(L);return 1;}
    jclass world_type=(*env)->GetObjectClass(env,world);
    const char* getters[]={obfuscated,named,oneclient};
    const char* signature=boolean?"()Z":"()J";
    const char* long_signatures[]={signature,signature,signature};
    jmethodID getter=alias_method(env,world_type,getters,long_signatures);
    jlong value=0;
    if(getter)value=boolean?(*env)->CallBooleanMethod(env,world,getter):(*env)->CallLongMethod(env,world,getter);
    ok=getter&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(world_type)(*env)->DeleteLocalRef(env,world_type);
    (*env)->DeleteLocalRef(env,world);
    if(!ok)return luaL_error(L,"could not read world state: %s",named);
    if(value>9007199254740991LL||value< -9007199254740991LL)return luaL_error(L,"world time exceeds Lua's exact integer range");
    if(boolean)lua_pushboolean(L,(int)value);else lua_pushnumber(L,(lua_Number)value);return 1;
}
static int world_time(lua_State* L) { return world_read(L,"L","getWorldTime","m_08839739",0); }
static int world_total_time(lua_State* L) { return world_read(L,"K","getTotalWorldTime","m_13949261",0); }
static int world_raining(lua_State* L) { return world_read(L,"S","isRaining","m_68511828",1); }
static int world_thundering(lua_State* L) { return world_read(L,"R","isThundering","m_44230367",1); }
static int world_daytime(lua_State* L) { return world_read(L,"w","isDaytime","m_55681841",1); }
static int client_boolean(lua_State* L,const char* obfuscated,const char* named,const char* oneclient) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject game=minecraft_instance(ctx);
    const char* names[]={obfuscated,named,oneclient};const char* signatures[]={"()Z","()Z","()Z"};
    jmethodID method=alias_method(env,ctx->minecraft,names,signatures);
    if(!game||!method)return luaL_error(L,"could not resolve Minecraft client state: %s",named);
    jboolean value=(*env)->CallBooleanMethod(env,game,method);
    if((*env)->ExceptionCheck(env))return luaL_error(L,"could not read Minecraft client state: %s",named);
    lua_pushboolean(L,value);return 1;
}
static int client_paused(lua_State* L) { return client_boolean(L,"V","isGamePaused","m_67869219"); }
static int client_singleplayer(lua_State* L) { return client_boolean(L,"F","isSingleplayer","m_10057689"); }
static int read_client_input(run_context* ctx,int* focused,int* screen_open) {
    JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return 0;
    jobject game=minecraft_instance(ctx);if(!game)return 0;
    jfieldID focus=player_field(env,ctx->minecraft,"w","inGameHasFocus","f_92501186","Z");
    const char* names[]={"m","currentScreen","f_70816363"};
    const char* signatures[]={"Laxu;","Lnet/minecraft/client/gui/GuiScreen;","Lnet/minecraft/unmapped/C_85740840;"};
    jfieldID screen=NULL;
    for(int i=0;i<3&&!screen;i++){
        screen=(*env)->GetFieldID(env,ctx->minecraft,names[i],signatures[i]);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);screen=NULL;}
    }
    if(!focus||!screen){(*env)->DeleteLocalRef(env,game);return 0;}
    *focused=(*env)->GetBooleanField(env,game,focus);
    jobject opened=(*env)->GetObjectField(env,game,screen);*screen_open=opened!=NULL;
    if(opened)(*env)->DeleteLocalRef(env,opened);
    (*env)->DeleteLocalRef(env,game);
    return !(*env)->ExceptionCheck(env);
}
static int client_input_state(lua_State* L,int screen) {
    int focused=0,opened=0;
    if(!read_client_input(context(L),&focused,&opened))return luaL_error(L,"could not read Minecraft input state");
    lua_pushboolean(L,screen?opened:focused);return 1;
}
static int client_game_focused(lua_State* L) { return client_input_state(L,0); }
static int client_screen_open(lua_State* L) { return client_input_state(L,1); }
static int client_window_focused(lua_State* L) { lua_pushboolean(L,mob_overlay_game_focused());return 1; }
static jclass load_game_class(run_context* ctx,const char* dotted);
static int key_code(lua_State* L,int argument) {
    size_t length=0;const char* name=luaL_checklstring(L,argument,&length);
    if(!length||length>32)return luaL_error(L,"use an LWJGL key name such as F6 or A");
    for(size_t i=0;i<length;i++)if(!((name[i]>='A'&&name[i]<='Z')||(name[i]>='0'&&name[i]<='9')||name[i]=='_'))return luaL_error(L,"key names must be uppercase LWJGL names");
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jclass type=load_game_class(ctx,"org.lwjgl.input.Keyboard");
    jmethodID index=type?(*env)->GetStaticMethodID(env,type,"getKeyIndex","(Ljava/lang/String;)I"):NULL;
    jstring value=(*env)->NewStringUTF(env,name);
    jint key=index&&value?(*env)->CallStaticIntMethod(env,type,index,value):0;
    if((*env)->ExceptionCheck(env)||key<=0||key>=256)return luaL_error(L,"could not resolve LWJGL key name");
    return key;
}
static int client_key_down(lua_State* L) {
    int key=key_code(L,1),focused=0,opened=0;
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!read_client_input(ctx,&focused,&opened))return luaL_error(L,"could not read Minecraft input state");
    jobject object=player(ctx);
    if(!object||!focused||opened){lua_pushboolean(L,0);return 1;}
    jclass type=load_game_class(ctx,"org.lwjgl.input.Keyboard");
    jmethodID down=type?(*env)->GetStaticMethodID(env,type,"isKeyDown","(I)Z"):NULL;
    jboolean held=down?(*env)->CallStaticBooleanMethod(env,type,down,key):JNI_FALSE;
    if(!down||(*env)->ExceptionCheck(env))return luaL_error(L,"could not read LWJGL key state");
    lua_pushboolean(L,held);return 1;
}
static int mouse_button(lua_State* L) {
    lua_Number button=luaL_checknumber(L,1);
    if(!(button>=0&&button<16)||button!=(int)button)return luaL_error(L,"mouse button must be an integer from 0 to 15");
    return (int)button;
}
static int client_mouse_down(lua_State* L) {
    int button=mouse_button(L),focused=0,opened=0;
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!read_client_input(ctx,&focused,&opened))return luaL_error(L,"could not read Minecraft input state");
    jobject object=player(ctx);
    if(!object||!focused||opened){lua_pushboolean(L,0);return 1;}
    jclass type=load_game_class(ctx,"org.lwjgl.input.Mouse");
    jmethodID down=type?(*env)->GetStaticMethodID(env,type,"isButtonDown","(I)Z"):NULL;
    jboolean held=down?(*env)->CallStaticBooleanMethod(env,type,down,button):JNI_FALSE;
    if(!down||(*env)->ExceptionCheck(env))return luaL_error(L,"could not read LWJGL mouse state");
    lua_pushboolean(L,held);return 1;
}
static int client_fps(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    const char* names[]={"ai","getDebugFPS","m_10005242"};jmethodID method=NULL;
    for(int i=0;i<3&&!method;i++){
        method=(*env)->GetStaticMethodID(env,ctx->minecraft,names[i],"()I");
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);method=NULL;}
    }
    jint value=method?(*env)->CallStaticIntMethod(env,ctx->minecraft,method):0;
    int ok=method&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(!ok)return luaL_error(L,"could not resolve client FPS mapping");
    lua_pushinteger(L,value);return 1;
}
static int push_client_window(lua_State* L,jint w,jint h,jboolean full) {
    if(w<0||h<0||w>32768||h>32768)return luaL_error(L,"invalid Minecraft display dimensions");
    lua_createtable(L,0,4);lua_pushinteger(L,w);lua_setfield(L,-2,"width");lua_pushinteger(L,h);lua_setfield(L,-2,"height");
    lua_pushboolean(L,full);lua_setfield(L,-2,"fullscreen");lua_pushboolean(L,mob_overlay_game_focused());lua_setfield(L,-2,"focused");return 1;
}
static int client_window(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject game=minecraft_instance(ctx);
    jfieldID width=player_field(env,ctx->minecraft,"d","displayWidth","f_31800787","I");
    jfieldID height=player_field(env,ctx->minecraft,"e","displayHeight","f_74192110","I");
    const char* names[]={"K","isFullScreen","m_57789599"};const char* signatures[]={"()Z","()Z","()Z"};
    jmethodID fullscreen=alias_method(env,ctx->minecraft,names,signatures);
    if(!game||!width||!height||!fullscreen)return luaL_error(L,"could not resolve Minecraft window mappings");
    jint w=(*env)->GetIntField(env,game,width),h=(*env)->GetIntField(env,game,height);
    jboolean full=(*env)->CallBooleanMethod(env,game,fullscreen);
    if((*env)->ExceptionCheck(env))return luaL_error(L,"could not read Minecraft window state");
    return push_client_window(L,w,h,full);
}
static jobject player_inventory(JNIEnv* env,jobject object) {
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={"bi","inventory","f_29439708"};
    const char* signatures[]={"Lwm;","Lnet/minecraft/entity/player/InventoryPlayer;","Lnet/minecraft/unmapped/C_87542771;"};
    jfieldID field=NULL;
    for(int i=0;type&&i<3&&!field;i++){
        field=(*env)->GetFieldID(env,type,names[i],signatures[i]);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);field=NULL;}
    }
    jobject inventory=field?(*env)->GetObjectField(env,object,field):NULL;
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);inventory=NULL;}
    if(type)(*env)->DeleteLocalRef(env,type);
    return inventory;
}
static int player_selected_slot(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jobject inventory=player_inventory(env,object);
    jclass inventory_type=inventory?(*env)->GetObjectClass(env,inventory):NULL;
    jfieldID slot=inventory_type?player_field(env,inventory_type,"c","currentItem","f_13682807","I"):NULL;
    jint value=slot?(*env)->GetIntField(env,inventory,slot):0;
    int ok=slot&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(inventory_type)(*env)->DeleteLocalRef(env,inventory_type);
    if(inventory)(*env)->DeleteLocalRef(env,inventory);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not resolve selected-slot mappings");
    lua_pushinteger(L,value);return 1;
}
static int push_java_string(lua_State* L,JNIEnv* env,jstring value) {
    jsize length=(*env)->GetStringLength(env,value);
    if((*env)->ExceptionCheck(env))return 0;
    int top=lua_gettop(L);luaL_Buffer buffer;luaL_buffinit(L,&buffer);
    for(jsize offset=0;offset<length;){
        jsize count=length-offset;if(count>128)count=128;
        wchar_t characters[128];char bytes[512];
        (*env)->GetStringRegion(env,value,offset,count,(jchar*)characters);
        if((*env)->ExceptionCheck(env)){lua_settop(L,top);return 0;}
        /* Preserve a surrogate pair that crosses the fixed-size chunk boundary. */
        if(offset+count<length&&characters[count-1]>=0xD800&&characters[count-1]<=0xDBFF)count--;
        int size=WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,characters,count,bytes,sizeof(bytes),NULL,NULL);
        if(!size){lua_settop(L,top);return 0;}
        luaL_addlstring(&buffer,bytes,(size_t)size);offset+=count;
    }
    luaL_pushresult(&buffer);return 1;
}
static jclass bundled_game_class(run_context*,const char*,const char*,const unsigned char*,size_t);
static jclass item_identity_type(lua_State* L) {
    jclass type=bundled_game_class(context(L),"catfood.runtime.v25.ItemIdentity","catfood/runtime/v25/ItemIdentity",catfood_item_identity,sizeof(catfood_item_identity));
    if(!type)luaL_error(L,"could not resolve item registry helper");return type;
}
static jclass nbt_copy_type(lua_State* L) {
    jclass type=bundled_game_class(context(L),"catfood.runtime.v28.NbtCopy","catfood/runtime/v28/NbtCopy",catfood_nbt_copy,sizeof(catfood_nbt_copy));
    if(!type)luaL_error(L,"could not resolve bounded NBT copier");return type;
}
static jclass block_entity_type(lua_State* L) {
    nbt_copy_type(L);
    jclass type=bundled_game_class(context(L),"catfood.runtime.v28.BlockEntityQuery","catfood/runtime/v28/BlockEntityQuery",catfood_block_entity,sizeof(catfood_block_entity));
    if(!type)luaL_error(L,"could not resolve block entity query helper");return type;
}
static jclass item_data_type(lua_State* L) {
    item_identity_type(L);
    jclass type=bundled_game_class(context(L),"catfood.runtime.v25.ItemData","catfood/runtime/v25/ItemData",catfood_item_data,sizeof(catfood_item_data));
    if(!type)luaL_error(L,"could not resolve shared item-copy helper");return type;
}
static void append_item_identity(lua_State* L,JNIEnv* env,jobjectArray identity) {
    if(!identity||(*env)->GetArrayLength(env,identity)!=2)luaL_error(L,"invalid item identity");
    jobject number=(*env)->GetObjectArrayElement(env,identity,0);
    jstring name=(jstring)(*env)->GetObjectArrayElement(env,identity,1);
    jclass integer=(*env)->FindClass(env,"java/lang/Integer");
    jmethodID value=integer?(*env)->GetMethodID(env,integer,"intValue","()I"):NULL;
    if(!number||!value||!(*env)->IsInstanceOf(env,number,integer))luaL_error(L,"invalid item registry ID");
    jint id=(*env)->CallIntMethod(env,number,value);
    if(id<0||(*env)->ExceptionCheck(env))luaL_error(L,"invalid item registry ID");
    lua_pushinteger(L,id);lua_setfield(L,-2,"id");
    if(!name||!push_java_string(L,env,name))luaL_error(L,"could not read item registry name");
    lua_setfield(L,-2,"registry_name");
    (*env)->DeleteLocalRef(env,number);(*env)->DeleteLocalRef(env,name);(*env)->DeleteLocalRef(env,integer);
}
static int push_item(lua_State* L,JNIEnv* env,jobject item);
static int player_held_item(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={"bA","getHeldItem","m_68650840"};
    const char* signatures[]={"()Lzx;","()Lnet/minecraft/item/ItemStack;","()Lnet/minecraft/unmapped/C_88708284;"};
    jmethodID getter=alias_method(env,type,names,signatures);
    jobject item=getter?(*env)->CallObjectMethod(env,object,getter):NULL;
    int ok=getter&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok){if(item)(*env)->DeleteLocalRef(env,item);return luaL_error(L,"could not resolve held-item mapping");}
    return push_item(L,env,item);
}
static int push_item(lua_State* L,JNIEnv* env,jobject item) {
    if(!item){lua_pushnil(L);return 1;}
    jclass item_type=(*env)->GetObjectClass(env,item);
    const char* display_names[]={"q","getDisplayName","m_33380262"};
    const char* string_signatures[]={"()Ljava/lang/String;","()Ljava/lang/String;","()Ljava/lang/String;"};
    const char* damage_names[]={"h","getItemDamage","m_30227787"};
    const char* max_stack_names[]={"c","getMaxStackSize","m_02549920"};
    const char* max_damage_names[]={"j","getMaxDamage","m_74550539"};
    const char* damageable_names[]={"e","isItemStackDamageable","m_47232453"};
    const char* int_signatures[]={"()I","()I","()I"};
    const char* bool_signatures[]={"()Z","()Z","()Z"};
    jmethodID display=alias_method(env,item_type,display_names,string_signatures);
    jmethodID damage=alias_method(env,item_type,damage_names,int_signatures);
    jmethodID max_stack=alias_method(env,item_type,max_stack_names,int_signatures);
    jmethodID max_damage=alias_method(env,item_type,max_damage_names,int_signatures);
    jmethodID damageable=alias_method(env,item_type,damageable_names,bool_signatures);
    jfieldID count=item_type?player_field(env,item_type,"b","stackSize","f_60602012","I"):NULL;
    jint item_count=0,item_damage=0,item_max_stack=0,item_max_damage=0;
    jboolean item_damageable=JNI_FALSE;
    jstring name=NULL;
    if(display&&damage&&count&&max_stack&&max_damage&&damageable){
        item_count=(*env)->GetIntField(env,item,count);
        item_damage=(*env)->CallIntMethod(env,item,damage);
        if(!(*env)->ExceptionCheck(env))item_max_stack=(*env)->CallIntMethod(env,item,max_stack);
        if(!(*env)->ExceptionCheck(env))item_max_damage=(*env)->CallIntMethod(env,item,max_damage);
        if(!(*env)->ExceptionCheck(env))item_damageable=(*env)->CallBooleanMethod(env,item,damageable);
        if(!(*env)->ExceptionCheck(env)&&item_max_stack>0&&item_max_damage>=0)name=(jstring)(*env)->CallObjectMethod(env,item,display);
    }
    int ok=name&&!(*env)->ExceptionCheck(env);
    if(ok){lua_createtable(L,0,7);ok=push_java_string(L,env,name);if(ok)lua_setfield(L,-2,"name");}
    if(ok){
        jclass identity_type=item_identity_type(L);
        jmethodID read=(*env)->GetStaticMethodID(env,identity_type,"read","(Ljava/lang/Object;)[Ljava/lang/Object;");
        jobjectArray identity=read?(jobjectArray)(*env)->CallStaticObjectMethod(env,identity_type,read,item):NULL;
        if(!identity||(*env)->ExceptionCheck(env))return game_call_error(L,"could not read item registry identity");
        append_item_identity(L,env,identity);(*env)->DeleteLocalRef(env,identity);
    }
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(name)(*env)->DeleteLocalRef(env,name);
    if(item_type)(*env)->DeleteLocalRef(env,item_type);
    (*env)->DeleteLocalRef(env,item);
    if(!ok)return luaL_error(L,"could not read held-item details");
    lua_pushinteger(L,item_count);lua_setfield(L,-2,"count");
    lua_pushinteger(L,item_damage);lua_setfield(L,-2,"damage");
    lua_pushinteger(L,item_max_stack);lua_setfield(L,-2,"max_stack");
    lua_pushinteger(L,item_max_damage);lua_setfield(L,-2,"max_damage");
    lua_pushboolean(L,item_damageable);lua_setfield(L,-2,"damageable");
    if(item_damageable){
        jlong remaining=(jlong)item_max_damage-item_damage;
        if(remaining<0)remaining=0;
        if(remaining>item_max_damage)remaining=item_max_damage;
        lua_pushinteger(L,(lua_Integer)remaining);lua_setfield(L,-2,"durability");
    }
    return 1;
}
static int inventory_read_slot(lua_State* L,int armor) {
    lua_Number requested=luaL_checknumber(L,1);
    if(requested!=requested||requested<0||requested>(armor?3:35)||requested!=(int)requested)return luaL_error(L,"%s slot must be an integer from 0 to %d",armor?"armor":"inventory",armor?3:35);
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jobject inventory=player_inventory(env,object);
    (*env)->DeleteLocalRef(env,object);
    jclass type=inventory?(*env)->GetObjectClass(env,inventory):NULL;
    const char* names[]={armor?"b":"a",armor?"armorInventory":"mainInventory",armor?"f_52412003":"f_35249023"};
    const char* signatures[]={"[Lzx;","[Lnet/minecraft/item/ItemStack;","[Lnet/minecraft/unmapped/C_88708284;"};
    jfieldID field=NULL;
    for(int i=0;type&&i<3&&!field;i++){
        field=(*env)->GetFieldID(env,type,names[i],signatures[i]);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);field=NULL;}
    }
    jobjectArray items=field?(jobjectArray)(*env)->GetObjectField(env,inventory,field):NULL;
    jobject item=NULL;int ok=items&&!(*env)->ExceptionCheck(env);
    if(ok){
        jsize length=(*env)->GetArrayLength(env,items);
        if(requested>=length)ok=0;
        else item=(*env)->GetObjectArrayElement(env,items,(jsize)requested);
    }
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);ok=0;}
    if(items)(*env)->DeleteLocalRef(env,items);
    if(type)(*env)->DeleteLocalRef(env,type);
    if(inventory)(*env)->DeleteLocalRef(env,inventory);
    if(!ok){if(item)(*env)->DeleteLocalRef(env,item);return luaL_error(L,"could not resolve inventory mappings");}
    return push_item(L,env,item);
}
static int inventory_slot(lua_State* L) { return inventory_read_slot(L,0); }
static int armor_slot(lua_State* L) { return inventory_read_slot(L,1); }
static int player_health(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={"bn","getHealth","m_09697920"};jmethodID method=NULL;
    for(int i=0;type&&i<3&&!method;i++){
        method=(*env)->GetMethodID(env,type,names[i],"()F");
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);method=NULL;}
    }
    float health=method?(*env)->CallFloatMethod(env,object,method):0;
    int ok=method&&!(*env)->ExceptionCheck(env);
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return luaL_error(L,"could not resolve player health mappings");
    lua_pushnumber(L,health);return 1;
}
static jobject game_class_loader(run_context* ctx) {
    if(!ctx->env||!ctx->minecraft)return NULL;
    JNIEnv* env=ctx->env;
    jclass class_type=(*env)->FindClass(env,"java/lang/Class");
    jmethodID get_loader=class_type?(*env)->GetMethodID(env,class_type,"getClassLoader","()Ljava/lang/ClassLoader;"):NULL;
    jobject loader=get_loader?(*env)->CallObjectMethod(env,ctx->minecraft,get_loader):NULL;
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);loader=NULL;}
    if(class_type)(*env)->DeleteLocalRef(env,class_type);
    return loader;
}
static jclass load_game_class(run_context* ctx,const char* name) {
    if(!ctx->env||!ctx->minecraft)return NULL;
    JNIEnv* env=ctx->env;
    jobject loader=game_class_loader(ctx);
    jclass loader_type=(*env)->FindClass(env,"java/lang/ClassLoader");
    jmethodID load=loader_type?(*env)->GetMethodID(env,loader_type,"loadClass","(Ljava/lang/String;)Ljava/lang/Class;"):NULL;
    jstring value=(*env)->NewStringUTF(env,name);
    jclass result=loader&&load&&value?(jclass)(*env)->CallObjectMethod(env,loader,load,value):NULL;
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);result=NULL;}
    if(value)(*env)->DeleteLocalRef(env,value);
    if(loader_type)(*env)->DeleteLocalRef(env,loader_type);
    if(loader)(*env)->DeleteLocalRef(env,loader);
    return result;
}
static jclass bundled_game_class(run_context* ctx,const char* name,const char* internal,const unsigned char* bytes,size_t length) {
    if(!ctx->env||!ctx->minecraft)return NULL;
    jclass task=load_game_class(ctx,name);
    if(task)return task;
    JNIEnv* env=ctx->env;
    jobject loader=game_class_loader(ctx);
    if(loader)task=(*env)->DefineClass(env,internal,loader,(const jbyte*)bytes,(jsize)length);
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);task=NULL;}
    if(loader)(*env)->DeleteLocalRef(env,loader);
    return task;
}
static jobject schedule_task(run_context* ctx,jobject game,jobject task,int callable,int* ok) {
    JNIEnv* env=ctx->env;
    if(stopped(ctx)){strcpy_s(ctx->game_error,sizeof(ctx->game_error),"script unloaded");*ok=0;return NULL;}
    const char* names[]={"a","addScheduledTask",callable?"m_34545824":"m_78135006"};
    const char* signature=callable?"(Ljava/util/concurrent/Callable;)Lcom/google/common/util/concurrent/ListenableFuture;":"(Ljava/lang/Runnable;)Lcom/google/common/util/concurrent/ListenableFuture;";
    const char* signatures[]={signature,signature,signature};
    jmethodID schedule=alias_method(env,ctx->minecraft,names,signatures);
    if(!schedule||!task){
        if(!ctx->game_error[0])strcpy_s(ctx->game_error,sizeof(ctx->game_error),schedule?"could not construct Minecraft task":"could not resolve Minecraft task scheduler");
        *ok=0;return NULL;
    }
    jobject future=task&&schedule?(*env)->CallObjectMethod(env,game,schedule,task):NULL;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);future=NULL;}
    jclass future_type=(*env)->FindClass(env,"java/util/concurrent/Future");
    jclass unit_type=(*env)->FindClass(env,"java/util/concurrent/TimeUnit");
    jmethodID get=future_type?(*env)->GetMethodID(env,future_type,"get","(JLjava/util/concurrent/TimeUnit;)Ljava/lang/Object;"):NULL;
    jfieldID millis_field=unit_type?(*env)->GetStaticFieldID(env,unit_type,"MILLISECONDS","Ljava/util/concurrent/TimeUnit;"):NULL;
    jobject millis=millis_field?(*env)->GetStaticObjectField(env,unit_type,millis_field):NULL;
    *ok=future&&get&&millis&&!(*env)->ExceptionCheck(env);
    jobject result=NULL;
    jclass timeout_type=(*env)->FindClass(env,"java/util/concurrent/TimeoutException");
    if(!timeout_type||(*env)->ExceptionCheck(env)){if((*env)->ExceptionCheck(env))capture_java_exception(ctx);*ok=0;}
    ULONGLONG deadline=GetTickCount64()+1000;
    while(*ok){
        if(stopped(ctx)){strcpy_s(ctx->game_error,sizeof(ctx->game_error),"script unloaded");*ok=0;break;}
        result=(*env)->CallObjectMethod(env,future,get,(jlong)25,millis);
        if(!(*env)->ExceptionCheck(env))break;
        jthrowable error=(*env)->ExceptionOccurred(env);(*env)->ExceptionClear(env);
        int retry=timeout_type&&(*env)->IsInstanceOf(env,error,timeout_type)&&GetTickCount64()<deadline;
        if(retry){(*env)->DeleteLocalRef(env,error);continue;}
        (*env)->Throw(env,error);capture_java_exception(ctx);(*env)->DeleteLocalRef(env,error);*ok=0;
    }
    if(!*ok&&future&&future_type){
        jmethodID cancel=(*env)->GetMethodID(env,future_type,"cancel","(Z)Z");
        if(cancel)(*env)->CallBooleanMethod(env,future,cancel,JNI_FALSE);
    }
    if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    if(millis)(*env)->DeleteLocalRef(env,millis);
    if(unit_type)(*env)->DeleteLocalRef(env,unit_type);
    if(future_type)(*env)->DeleteLocalRef(env,future_type);
    if(future)(*env)->DeleteLocalRef(env,future);
    if(timeout_type)(*env)->DeleteLocalRef(env,timeout_type);
    return result;
}
static int perform_action(run_context* ctx,jobject object,jobject target,jmethodID method,jfieldID field,jobject value) {
    JNIEnv* env=ctx->env;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return 0;}
    if(!target||!value||(!method&&!field))return 0;
    jclass type=(*env)->GetObjectClass(env,target);
    jobject game=minecraft_instance(ctx);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jclass task_type=bundled_game_class(ctx,"catfood.runtime.v3.ClientTask","catfood/runtime/v3/ClientTask",catfood_client_task,sizeof(catfood_client_task));
    jmethodID constructor=task_type?(*env)->GetMethodID(env,task_type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/reflect/Method;Ljava/lang/reflect/Field;Ljava/lang/Object;)V"):NULL;
    jobject reflected_field=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject reflected_method=method&&type?(*env)->ToReflectedMethod(env,type,method,JNI_FALSE):NULL;
    jobject reflected_target_field=field&&type?(*env)->ToReflectedField(env,type,field,JNI_FALSE):NULL;
    jobject task=game&&constructor&&reflected_field&&(reflected_method||reflected_target_field)?(*env)->NewObject(env,task_type,constructor,game,reflected_field,object,target,reflected_method,reflected_target_field,value):NULL;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);task=NULL;}
    int ok=0;
    jobject result=schedule_task(ctx,game,task,0,&ok);
    if(result)(*env)->DeleteLocalRef(env,result);
    if(task)(*env)->DeleteLocalRef(env,task);
    if(reflected_method)(*env)->DeleteLocalRef(env,reflected_method);
    if(reflected_target_field)(*env)->DeleteLocalRef(env,reflected_target_field);
    if(reflected_field)(*env)->DeleteLocalRef(env,reflected_field);
    if(task_type)(*env)->DeleteLocalRef(env,task_type);
    if(game)(*env)->DeleteLocalRef(env,game);
    if(type)(*env)->DeleteLocalRef(env,type);
    return ok;
}
static int send_chat(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    size_t length=0;
    const char* message=luaL_checklstring(L,1,&length);
    if(!length||length>400||memchr(message,0,length)||memchr(message,'\r',length)||memchr(message,'\n',length))return luaL_error(L,"chat must be one non-empty line of at most 100 characters");
    wchar_t characters[100];
    int character_count=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,message,(int)length,characters,100);
    if(!character_count)return luaL_error(L,"chat must contain valid UTF-8 and at most 100 UTF-16 characters");
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object)return luaL_error(L,"player is unavailable");
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={"e","sendChatMessage","m_83442988"};
    const char* signatures[]={"(Ljava/lang/String;)V","(Ljava/lang/String;)V","(Ljava/lang/String;)V"};
    jmethodID method=alias_method(env,type,names,signatures);
    jstring value=(*env)->NewString(env,(const jchar*)characters,character_count);
    int ok=perform_action(ctx,object,object,method,NULL,value);
    if(value)(*env)->DeleteLocalRef(env,value);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return game_call_error(L,"Minecraft chat task failed or timed out");
    return 0;
}
static int select_slot(lua_State* L) {
    lua_Number requested=luaL_checknumber(L,1);
    if(requested!=requested||requested<0||requested>8||requested!=(int)requested)return luaL_error(L,"hotbar slot must be an integer from 0 to 8");
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object)return luaL_error(L,"player is unavailable");
    jobject inventory=player_inventory(env,object);
    jclass type=inventory?(*env)->GetObjectClass(env,inventory):NULL;
    jfieldID field=type?player_field(env,type,"c","currentItem","f_13682807","I"):NULL;
    jclass integer=(*env)->FindClass(env,"java/lang/Integer");
    jmethodID value_of=integer?(*env)->GetStaticMethodID(env,integer,"valueOf","(I)Ljava/lang/Integer;"):NULL;
    jobject value=value_of?(*env)->CallStaticObjectMethod(env,integer,value_of,(jint)requested):NULL;
    int ok=perform_action(ctx,object,inventory,NULL,field,value);
    if(value)(*env)->DeleteLocalRef(env,value);
    if(integer)(*env)->DeleteLocalRef(env,integer);
    if(type)(*env)->DeleteLocalRef(env,type);
    if(inventory)(*env)->DeleteLocalRef(env,inventory);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return game_call_error(L,"Minecraft hotbar task failed or timed out");
    return 0;
}
static int local_message(lua_State* L) {
    size_t length=0;const char* text=luaL_checklstring(L,1,&length);
    if(!length||length>16384||memchr(text,0,length))return luaL_error(L,"local message must contain 1 to 4096 UTF-16 characters and no NUL bytes");
    wchar_t characters[4096];
    int count=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,text,(int)length,characters,4096);
    if(!count)return luaL_error(L,"local message must contain valid UTF-8 and at most 4096 UTF-16 characters");
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject object=player(ctx);
    if(!object)return luaL_error(L,"player is unavailable");
    jclass type=(*env)->GetObjectClass(env,object),component_type=NULL;
    const char* classes[]={"fa","net.minecraft.util.ChatComponentText","net.minecraft.unmapped.C_69136080"};
    const char* names[]={"a","addChatMessage","m_28323918"};
    const char* signatures[]={"(Leu;)V","(Lnet/minecraft/util/IChatComponent;)V","(Lnet/minecraft/unmapped/C_95231345;)V"};
    jmethodID method=NULL;
    /* Only the matching component namespace can satisfy the method's parameter. */
    for(int i=0;i<3&&!component_type;i++){
        jmethodID candidate=type?(*env)->GetMethodID(env,type,names[i],signatures[i]):NULL;
        if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        if(candidate){component_type=load_game_class(ctx,classes[i]);if(component_type)method=candidate;}
    }
    jmethodID constructor=component_type?(*env)->GetMethodID(env,component_type,"<init>","(Ljava/lang/String;)V"):NULL;
    jstring value=(*env)->NewString(env,(const jchar*)characters,count);
    jobject component=constructor&&value?(*env)->NewObject(env,component_type,constructor,value):NULL;
    int ok=perform_action(ctx,object,object,method,NULL,component);
    if(component)(*env)->DeleteLocalRef(env,component);
    if(value)(*env)->DeleteLocalRef(env,value);
    if(component_type)(*env)->DeleteLocalRef(env,component_type);
    if(type)(*env)->DeleteLocalRef(env,type);
    (*env)->DeleteLocalRef(env,object);
    if(!ok)return game_call_error(L,"Minecraft local message task failed or timed out");
    return 0;
}
/* Query JNI locals are owned by the per-API frame in protected_game_call. */
static jobject query_world(lua_State* L,jobject* object,jfieldID* world_field) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)luaL_error(L,"Minecraft 1.8.9 is unavailable");
    *object=player(ctx);
    if(!*object)return NULL;
    jclass type=(*env)->GetObjectClass(env,*object);
    *world_field=player_world_field(env,type);
    jobject world=*world_field?(*env)->GetObjectField(env,*object,*world_field):NULL;
    if(!*world_field||(*env)->ExceptionCheck(env))luaL_error(L,"could not resolve player world mapping");
    return world;
}
static jobject perform_query(run_context* ctx,jobject object,jobject world,jfieldID world_field,jobject target,jmethodID condition,jmethodID action,jobjectArray arguments,int* ok) {
    JNIEnv* env=ctx->env;*ok=0;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return NULL;}
    if(!action||!arguments)return NULL;
    jobject game=minecraft_instance(ctx);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jclass player_type=(*env)->GetObjectClass(env,object),target_type=(*env)->GetObjectClass(env,target);
    jclass query_type=bundled_game_class(ctx,"catfood.runtime.v4.ClientQuery","catfood/runtime/v4/ClientQuery",catfood_client_query,sizeof(catfood_client_query));
    jmethodID constructor=query_type?(*env)->GetMethodID(env,query_type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/reflect/Method;Ljava/lang/reflect/Method;[Ljava/lang/Object;)V"):NULL;
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=world_field&&player_type?(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE):NULL;
    jobject action_ref=target_type?(*env)->ToReflectedMethod(env,target_type,action,JNI_FALSE):NULL;
    jobject condition_ref=condition&&target_type?(*env)->ToReflectedMethod(env,target_type,condition,JNI_FALSE):NULL;
    jobject task=game&&constructor&&player_ref&&world_ref&&action_ref&&(!condition||condition_ref)?(*env)->NewObject(env,query_type,constructor,game,player_ref,object,world_ref,world,target,condition_ref,action_ref,arguments):NULL;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return NULL;}
    return schedule_task(ctx,game,task,1,ok);
}
static int player_action(lua_State* L,int sprint) {
    if(sprint)luaL_checktype(L,1,LUA_TBOOLEAN);
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world)return luaL_error(L,"player or world is unavailable");
    jclass type=(*env)->GetObjectClass(env,object);
    const char* names[]={sprint?"d":"bw",sprint?"setSprinting":"swingItem",sprint?"m_48388745":"m_68509015"};
    const char* signature=sprint?"(Z)V":"()V";const char* signatures[]={signature,signature,signature};
    jmethodID method=type?alias_method(env,type,names,signatures):NULL;
    jclass object_type=(*env)->FindClass(env,"java/lang/Object");
    jobjectArray arguments=object_type?(*env)->NewObjectArray(env,sprint?1:0,object_type,NULL):NULL;
    if(sprint&&arguments){
        jclass boolean_type=(*env)->FindClass(env,"java/lang/Boolean");
        jfieldID field=boolean_type?(*env)->GetStaticFieldID(env,boolean_type,lua_toboolean(L,1)?"TRUE":"FALSE","Ljava/lang/Boolean;"):NULL;
        jobject value=field?(*env)->GetStaticObjectField(env,boolean_type,field):NULL;
        if(!value||(*env)->ExceptionCheck(env))return luaL_error(L,"could not prepare sprint state");
        (*env)->SetObjectArrayElement(env,arguments,0,value);
    }
    if(!method||!arguments||(*env)->ExceptionCheck(env))return luaL_error(L,"could not resolve Minecraft player action mappings");
    int ok=0;perform_query(ctx,object,world,world_field,object,NULL,method,arguments,&ok);
    if(!ok)return game_call_error(L,"Minecraft player action failed or timed out");
    return 0;
}
static int player_swing_hand(lua_State* L) { return player_action(L,0); }
static int player_set_sprinting(lua_State* L) { return player_action(L,1); }
static int player_set_rotation(lua_State* L) {
    double yaw=luaL_checknumber(L,1),pitch=luaL_checknumber(L,2);
    if(!isfinite(yaw)||!isfinite(pitch)||pitch < -90||pitch > 90)return luaL_error(L,"yaw must be finite and pitch must be from -90 to 90");
    yaw=fmod(yaw,360.0);if(yaw>=180)yaw-=360;if(yaw < -180)yaw+=360;
    jfloat normalized=(jfloat)yaw;if(normalized>=180)normalized=-180;
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world)return luaL_error(L,"player or world is unavailable");
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v33.RotationAction","catfood/runtime/v33/RotationAction",catfood_rotation_action,sizeof(catfood_rotation_action));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;FF)V"):NULL;
    jobject task=ctor&&game&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world,normalized,(jfloat)pitch):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare view rotation");
    int ok=0;schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft view rotation failed or timed out");
    return 0;
}
static jint bounded_integer_argument(lua_State* L,int index,int maximum,int optional) {
    lua_Number value=optional?luaL_optnumber(L,index,0):luaL_checknumber(L,index);
    if(!(value>=0&&value<=maximum)||value!=(int)value)luaL_error(L,"argument %d must be an integer from 0 to %d",index,maximum);
    return (jint)value;
}
static int container_action(lua_State* L,int mode) {
    jint window=bounded_integer_argument(L,1,127,0),slot=mode==3?0:bounded_integer_argument(L,2,32767,0);
    jint button=mode==1||mode==3?0:bounded_integer_argument(L,3,mode==2?8:1,mode==0||mode==4||mode==6);
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world)return luaL_error(L,"player or world is unavailable");
    jclass player_type=(*env)->GetObjectClass(env,object);jfieldID container_field=NULL;
    const char* names[]={"bk","openContainer","f_25936683"};
    const char* signatures[]={"Lxi;","Lnet/minecraft/inventory/Container;","Lnet/minecraft/unmapped/C_46053237;"};
    for(int i=0;i<3&&!container_field;i++){
        container_field=(*env)->GetFieldID(env,player_type,names[i],signatures[i]);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);container_field=NULL;}
    }
    jobject container=container_field?(*env)->GetObjectField(env,object,container_field):NULL;
    if(!container||(*env)->ExceptionCheck(env))return luaL_error(L,"active container is unavailable");
    jobject game=minecraft_instance(ctx);jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    jobject task=NULL;
    if(!game||!player_ref||!world_ref||(*env)->ExceptionCheck(env))return game_call_error(L,"could not capture container action context");
    if(mode==3){
        const char* screen_names[]={"m","currentScreen","f_70816363"};
        const char* screen_signatures[]={"Laxu;","Lnet/minecraft/client/gui/GuiScreen;","Lnet/minecraft/unmapped/C_85740840;"};
        jfieldID screen_field=NULL;
        for(int i=0;i<3&&!screen_field;i++){
            screen_field=(*env)->GetFieldID(env,ctx->minecraft,screen_names[i],screen_signatures[i]);
            if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);screen_field=NULL;}
        }
        if(!screen_field)return luaL_error(L,"could not resolve Minecraft screen mappings");
        jobject screen=(*env)->GetObjectField(env,game,screen_field);
        jclass action=bundled_game_class(ctx,"catfood.runtime.v16.ContainerClose","catfood/runtime/v16/ContainerClose",catfood_container_close,sizeof(catfood_container_close));
        jmethodID constructor=action?(*env)->GetMethodID(env,action,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;I)V"):NULL;
        if(constructor&&game&&player_ref&&world_ref)task=(*env)->NewObject(env,action,constructor,game,player_ref,object,world_ref,world,container,screen,window);
    }else{
        jclass action=bundled_game_class(ctx,"catfood.runtime.v14.ContainerAction","catfood/runtime/v14/ContainerAction",catfood_container_action,sizeof(catfood_container_action));
        jmethodID constructor=action?(*env)->GetMethodID(env,action,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/Object;IIII)V"):NULL;
        if(constructor&&game&&player_ref&&world_ref)task=(*env)->NewObject(env,action,constructor,game,player_ref,object,world_ref,world,container,window,slot,button,(jint)mode);
    }
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"could not prepare container action");}
    int ok=0;schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft container action failed or timed out");
    return 0;
}
static int container_click(lua_State* L) {
    int mode=0;
    if(!lua_isnoneornil(L,4)){
        luaL_checktype(L,4,LUA_TSTRING);size_t length=0;const char* action=lua_tolstring(L,4,&length);
        if(length==4&&!memcmp(action,"drop",4))mode=4;
        else if(length==7&&!memcmp(action,"collect",7))mode=6;
        else if(length!=6||memcmp(action,"pickup",6))return luaL_error(L,"slot action must be pickup, drop or collect");
    }
    return container_action(L,mode);
}
static int container_quick_move(lua_State* L) { return container_action(L,1); }
static int container_swap_hotbar(lua_State* L) { return container_action(L,2); }
static int container_close(lua_State* L) { return container_action(L,3); }
static int game_boolean_result(lua_State* L,jobject result) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    jclass type=(*env)->FindClass(env,"java/lang/Boolean");
    jmethodID value=type?(*env)->GetMethodID(env,type,"booleanValue","()Z"):NULL;
    if(!value||!result||!(*env)->IsInstanceOf(env,result,type))return luaL_error(L,"invalid Minecraft boolean result");
    jboolean answer=(*env)->CallBooleanMethod(env,result,value);
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"could not read Minecraft boolean result");}
    return answer!=JNI_FALSE;
}
static int gui_type(lua_State* L) {
    luaL_checktype(L,1,LUA_TSTRING);size_t length=0;const char* text=luaL_checklstring(L,1,&length);
    if(length>1024)return luaL_error(L,"GUI text supports at most 256 UTF-16 units");
    for(size_t i=0;i<length;i++)if((unsigned char)text[i]<32||(unsigned char)text[i]==127)return luaL_error(L,"GUI text cannot contain ASCII controls; use the optional key argument");
    wchar_t characters[256];int count=length?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,text,(int)length,characters,256):0;
    if(length&&!count)return luaL_error(L,"GUI text must be valid UTF-8 with at most 256 UTF-16 units");
    int key=-1;if(!lua_isnoneornil(L,2)){luaL_checktype(L,2,LUA_TSTRING);key=key_code(L,2);}
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject game=minecraft_instance(ctx);jstring value=(*env)->NewString(env,(const jchar*)characters,count);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v42.GuiKeyAction","catfood/runtime/v42/GuiKeyAction",catfood_gui_keys,sizeof(catfood_gui_keys));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/String;I)V"):NULL;
    jobject task=ctor&&game&&value?(*env)->NewObject(env,type,ctor,game,value,(jint)key):NULL;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"could not prepare GUI text input");}
    int ok=0;jintArray result=(jintArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok||!result)return game_call_error(L,"Minecraft GUI text input failed or timed out");
    if((*env)->GetArrayLength(env,result)!=1)return luaL_error(L,"invalid GUI input result");
    jint dispatched;(*env)->GetIntArrayRegion(env,result,0,1,&dispatched);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy GUI input result");
    if(dispatched<0||dispatched>count+(key>=0))return luaL_error(L,"invalid GUI input event count");
    lua_pushinteger(L,dispatched);return 1;
}
static int gui_click(lua_State* L) {
    jint x=bounded_integer_argument(L,1,32768,0),y=bounded_integer_argument(L,2,32768,0),button=bounded_integer_argument(L,3,15,1);
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject game=minecraft_instance(ctx);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v41.GuiAction","catfood/runtime/v41/GuiAction",catfood_gui_action,sizeof(catfood_gui_action));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;III)V"):NULL;
    jobject task=ctor&&game?(*env)->NewObject(env,type,ctor,game,x,y,button):NULL;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"could not prepare GUI click");}
    int ok=0;jobject result=schedule_task(ctx,game,task,1,&ok);
    if(!ok||!result)return game_call_error(L,"Minecraft GUI click failed or timed out");
    lua_pushboolean(L,game_boolean_result(L,result));return 1;
}
static int player_interaction(lua_State* L,int action) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world)return luaL_error(L,"player or world is unavailable");
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    jclass type=action>=2?bundled_game_class(ctx,"catfood.runtime.v37.MoreInteraction","catfood/runtime/v37/MoreInteraction",catfood_more_interaction,sizeof(catfood_more_interaction)):bundled_game_class(ctx,"catfood.runtime.v18.Interaction","catfood/runtime/v18/Interaction",catfood_interaction,sizeof(catfood_interaction));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;I)V"):NULL;
    jobject task=ctor&&game&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world,(jint)action):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare Minecraft interaction");
    int ok=0;jobject result=schedule_task(ctx,game,task,1,&ok);
    if(!ok||!result)return game_call_error(L,"Minecraft interaction failed or timed out");
    int used=game_boolean_result(L,result);
    if(action==2||action==4)return 0;
    lua_pushboolean(L,used);return 1;
}
static int use_item(lua_State* L) { return player_interaction(L,0); }
static int interact_block(lua_State* L) { return player_interaction(L,1); }
static int stop_using_item(lua_State* L) { return player_interaction(L,2); }
static int interact_entity(lua_State* L) { return player_interaction(L,3); }
static int open_inventory(lua_State* L) { return player_interaction(L,4); }
static int attack_entity(lua_State* L) { return player_interaction(L,5); }
static int drop_item(lua_State* L) { if(!lua_isnoneornil(L,1))luaL_checktype(L,1,LUA_TBOOLEAN);return player_interaction(L,lua_toboolean(L,1)?7:6); }
static int client_snapshot(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject game=minecraft_instance(ctx);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v32.ClientSnapshotQuery","catfood/runtime/v32/ClientSnapshotQuery",catfood_client_snapshot,sizeof(catfood_client_snapshot));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;)V"):NULL;
    jobject task=ctor&&game?(*env)->NewObject(env,type,ctor,game):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare client snapshot");
    int ok=0;jintArray result=(jintArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok||!result)return game_call_error(L,"Minecraft client snapshot failed or timed out");
    if((*env)->GetArrayLength(env,result)!=8)return luaL_error(L,"invalid client snapshot");
    jint values[8];(*env)->GetIntArrayRegion(env,result,0,8,values);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy client snapshot");
    if(values[0]<0)return luaL_error(L,"invalid client snapshot FPS");
    for(int i=3;i<8;i++)if(values[i]!=0&&values[i]!=1)return luaL_error(L,"invalid client snapshot flag");
    lua_createtable(L,0,6);lua_pushinteger(L,values[0]);lua_setfield(L,-2,"fps");
    const char* fields[]={"paused","singleplayer","game_focused","screen_open"};
    for(int i=0;i<4;i++){lua_pushboolean(L,values[4+i]);lua_setfield(L,-2,fields[i]);}
    push_client_window(L,values[1],values[2],(jboolean)values[3]);lua_setfield(L,-2,"window");return 1;
}
static int client_screen(lua_State* L) {
    int include_buttons=0;if(!lua_isnoneornil(L,1)){luaL_checktype(L,1,LUA_TBOOLEAN);include_buttons=lua_toboolean(L,1);}
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!env||!ctx->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    jobject game=minecraft_instance(ctx);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v40.ScreenQuery","catfood/runtime/v40/ScreenQuery",catfood_screen_query,sizeof(catfood_screen_query));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Z)V"):NULL;
    jobject task=ctor&&game?(*env)->NewObject(env,type,ctor,game,(jboolean)include_buttons):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare screen query");
    int ok=0;jobjectArray result=(jobjectArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft screen query failed or timed out");
    if(!result){lua_pushnil(L);return 1;}
    if((*env)->GetArrayLength(env,result)!=4)return luaL_error(L,"invalid screen snapshot");
    jstring name=(jstring)(*env)->GetObjectArrayElement(env,result,0);
    jobject window=(*env)->GetObjectArrayElement(env,result,1);
    jintArray dimensions=(jintArray)(*env)->GetObjectArrayElement(env,result,2);
    if(!dimensions||(*env)->GetArrayLength(env,dimensions)!=2)return luaL_error(L,"invalid screen dimensions");
    jint size[2];(*env)->GetIntArrayRegion(env,dimensions,0,2,size);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy screen dimensions");
    for(int i=0;i<2;i++)if(size[i]<0||size[i]>32768)return luaL_error(L,"invalid screen dimensions");
    lua_createtable(L,0,4);
    lua_pushinteger(L,size[0]);lua_setfield(L,-2,"width");lua_pushinteger(L,size[1]);lua_setfield(L,-2,"height");
    if(!name||!push_java_string(L,env,name))return luaL_error(L,"invalid screen class name");
    lua_setfield(L,-2,"class_name");
    if(window){
        jclass integer=(*env)->FindClass(env,"java/lang/Integer");jmethodID value=integer?(*env)->GetMethodID(env,integer,"intValue","()I"):NULL;
        if(!value||!(*env)->IsInstanceOf(env,window,integer))return luaL_error(L,"invalid screen window ID");
        jint id=(*env)->CallIntMethod(env,window,value);
        if(id<0||(*env)->ExceptionCheck(env))return luaL_error(L,"invalid screen window ID");
        lua_pushinteger(L,id);lua_setfield(L,-2,"window_id");
    }
    if(include_buttons){
        jobjectArray buttons=(jobjectArray)(*env)->GetObjectArrayElement(env,result,3);
        if(!buttons)return luaL_error(L,"missing GUI button snapshot");
        jsize count=(*env)->GetArrayLength(env,buttons);if(count>256)return luaL_error(L,"too many GUI buttons");
        lua_createtable(L,count,0);
        for(int i=0;i<count;i++){
            jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,buttons,i);
            if(!row||(*env)->GetArrayLength(env,row)!=2)return luaL_error(L,"invalid GUI button record");
            jstring label=(jstring)(*env)->GetObjectArrayElement(env,row,0);
            jintArray data=(jintArray)(*env)->GetObjectArrayElement(env,row,1);
            if(!data||(*env)->GetArrayLength(env,data)!=7)return luaL_error(L,"invalid GUI button fields");
            jint values[7];(*env)->GetIntArrayRegion(env,data,0,7,values);
            if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy GUI button fields");
            if(values[3]<0||values[3]>32768||values[4]<0||values[4]>32768||values[5]<0||values[5]>1||values[6]<0||values[6]>1)return luaL_error(L,"invalid GUI button dimensions or flags");
            lua_createtable(L,0,8);const char* fields[]={"id","x","y","width","height","enabled","visible"};
            for(int j=0;j<7;j++){if(j<5)lua_pushinteger(L,values[j]);else lua_pushboolean(L,values[j]);lua_setfield(L,-2,fields[j]);}
            if(label){if(!push_java_string(L,env,label))return luaL_error(L,"could not copy GUI button label");lua_setfield(L,-2,"label");(*env)->DeleteLocalRef(env,label);}
            lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,data);(*env)->DeleteLocalRef(env,row);
        }
        lua_setfield(L,-2,"buttons");
    }
    return 1;
}

static int hud_message(lua_State* L) {
    size_t length=0;const char* text=luaL_checklstring(L,1,&length);
    if(length>1024||memchr(text,0,length)||memchr(text,'\r',length)||memchr(text,'\n',length))return luaL_error(L,"HUD message must be one line of at most 256 UTF-16 characters and contain no NUL bytes");
    wchar_t characters[256];
    int count=length?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,text,(int)length,characters,256):0;
    if(length&&!count)return luaL_error(L,"HUD message must contain valid UTF-8 and at most 256 UTF-16 characters");
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world)return luaL_error(L,"player or world is unavailable");
    jobject game=minecraft_instance(ctx);jfieldID field=NULL;
    const char* fields[]={"q","ingameGUI","f_28235293"};
    const char* field_signatures[]={"Lavo;","Lnet/minecraft/client/gui/GuiIngame;","Lnet/minecraft/unmapped/C_97866173;"};
    for(int i=0;i<3&&!field;i++){
        field=(*env)->GetFieldID(env,ctx->minecraft,fields[i],field_signatures[i]);
        if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);field=NULL;}
    }
    jobject hud=field&&game?(*env)->GetObjectField(env,game,field):NULL;
    if(!hud||(*env)->ExceptionCheck(env))return luaL_error(L,"Minecraft HUD is unavailable");
    jclass type=(*env)->GetObjectClass(env,hud);
    const char* names[]={"a","setRecordPlaying","m_62518566"};
    const char* signatures[]={"(Ljava/lang/String;Z)V","(Ljava/lang/String;Z)V","(Ljava/lang/String;Z)V"};
    jmethodID method=type?alias_method(env,type,names,signatures):NULL;
    jclass object_type=(*env)->FindClass(env,"java/lang/Object"),boolean_type=(*env)->FindClass(env,"java/lang/Boolean");
    jfieldID false_field=boolean_type?(*env)->GetStaticFieldID(env,boolean_type,"FALSE","Ljava/lang/Boolean;"):NULL;
    jobject color_cycle=false_field?(*env)->GetStaticObjectField(env,boolean_type,false_field):NULL;
    jstring value=(*env)->NewString(env,(const jchar*)characters,count);
    jobjectArray arguments=object_type?(*env)->NewObjectArray(env,2,object_type,NULL):NULL;
    if(!method||!arguments||!value||!color_cycle||(*env)->ExceptionCheck(env))return luaL_error(L,"could not resolve Minecraft HUD mappings");
    (*env)->SetObjectArrayElement(env,arguments,0,value);(*env)->SetObjectArrayElement(env,arguments,1,color_cycle);
    int ok=0;perform_query(ctx,object,world,world_field,hud,NULL,method,arguments,&ok);
    if(!ok)return game_call_error(L,"Minecraft HUD task failed or timed out");
    return 0;
}
static int world_difficulty(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world){lua_pushnil(L);return 1;}
    jclass type=(*env)->GetObjectClass(env,world);
    const char* names[]={"aa","getDifficulty","m_94969461"};
    const char* signatures[]={"()Loj;","()Lnet/minecraft/world/EnumDifficulty;","()Lnet/minecraft/unmapped/C_57526564;"};
    jmethodID getter=type?alias_method(env,type,names,signatures):NULL;
    jobject difficulty=getter?(*env)->CallObjectMethod(env,world,getter):NULL;
    if(!difficulty||(*env)->ExceptionCheck(env))return luaL_error(L,"could not read world difficulty");
    jclass difficulty_type=(*env)->GetObjectClass(env,difficulty);
    const char* id_names[]={"a","getDifficultyId","m_51872024"};const char* id_signatures[]={"()I","()I","()I"};
    jmethodID id=difficulty_type?alias_method(env,difficulty_type,id_names,id_signatures):NULL;
    jint value=id?(*env)->CallIntMethod(env,difficulty,id):-1;
    if(!id||(*env)->ExceptionCheck(env)||value<0||value>3)return luaL_error(L,"invalid world difficulty");
    const char* labels[]={"peaceful","easy","normal","hard"};
    lua_createtable(L,0,2);lua_pushinteger(L,value);lua_setfield(L,-2,"id");
    lua_pushstring(L,labels[value]);lua_setfield(L,-2,"name");return 1;
}
static size_t dense_array_count(lua_State* L,int index,int limit,const char* label) {
    luaL_checktype(L,index,LUA_TTABLE);size_t count=lua_objlen(L,index),entries=0;
    if(count>(size_t)limit)luaL_error(L,"%s supports at most %d entries",label,limit);
    lua_pushnil(L);while(lua_next(L,index)){
        if(lua_type(L,-2)!=LUA_TNUMBER)luaL_error(L,"%s must be a dense array",label);
        lua_Number key=lua_tonumber(L,-2);
        if(!(key>=1&&key<=count)||key!=(int)key)luaL_error(L,"%s must be a dense array",label);
        entries++;lua_pop(L,1);
    }
    if(entries!=count)luaL_error(L,"%s must be a dense array",label);return count;
}
#include "drawing_bindings.h"
static int draw_field(lua_State* L,const char* name,int optional,int fallback,int minimum,int maximum) {
    draw_rawfield(L,name);lua_Number value=optional&&lua_isnil(L,-1)?fallback:luaL_checknumber(L,-1);lua_pop(L,1);
    if(!(value>=minimum&&value<=maximum)||value!=(int)value)luaL_error(L,"drawing %s must be an integer from %d to %d",name,minimum,maximum);
    return (int)value;
}
static int clear_draw(lua_State* L) {
    run_context* ctx=context(L);mob_overlay_destroy(ctx->drawing);ctx->drawing=NULL;font_clear_cache(L);return 0;
}
static int draw_frame(lua_State* L) {
    run_context* ctx=context(L);
    if(!ctx->managed)return luaL_error(L,"drawing requires managed Execute");
    size_t count=dense_array_count(L,1,DRAW_OVERLAY_LIMIT,"drawing commands");
    mob_frame frame={0};client_window(L);
    draw_rawfield(L,"width");frame.width=(int)lua_tointeger(L,-1);lua_pop(L,1);
    draw_rawfield(L,"height");frame.height=(int)lua_tointeger(L,-1);lua_pop(L,2);
    if(frame.width<=0||frame.height<=0)return luaL_error(L,"Minecraft display is not ready for drawing");
    int font_count=0;
    for(size_t i=0;i<count;i++){
        lua_rawgeti(L,1,(int)i+1);luaL_checktype(L,-1,LUA_TTABLE);draw_command* cmd=&frame.drawing[i];
        draw_rawfield(L,"type");luaL_checktype(L,-1,LUA_TSTRING);size_t kind_length=0;const char* kind=lua_tolstring(L,-1,&kind_length);
        const char* kinds[]={"line","box","text","circle","rounded_rect","progress","polygon","arc","image"};cmd->kind=-1;
        for(int k=0;k<9;k++)if(kind_length==strlen(kinds[k])&&!memcmp(kind,kinds[k],kind_length))cmd->kind=k;lua_pop(L,1);
        if(cmd->kind<0)return luaL_error(L,"unknown drawing type");
        cmd->x=draw_field(L,"x",cmd->kind==6,0,-32768,32768);cmd->y=draw_field(L,"y",cmd->kind==6,0,-32768,32768);
        cmd->width=draw_field(L,"width",1,1,1,8);cmd->color=draw_color(L,"color",RGB(0,220,255));
        cmd->alpha=(int)floor(draw_number(L,"opacity",1,0,1)*255+0.5);
        if(cmd->kind==2){cmd->font=font_options(L,lua_gettop(L),1,&cmd->size,&cmd->shadow);if(cmd->font&&++font_count>16)return luaL_error(L,"a drawing frame supports at most 16 Minecraft text commands");}
        if(cmd->kind==2){
            draw_rawfield(L,"align");
            if(!lua_isnil(L,-1)){
                luaL_checktype(L,-1,LUA_TSTRING);size_t length=0;const char* alignment=lua_tolstring(L,-1,&length);
                if(length==4&&!memcmp(alignment,"left",4))cmd->align=0;
                else if(length==6&&!memcmp(alignment,"center",6))cmd->align=1;
                else if(length==5&&!memcmp(alignment,"right",5))cmd->align=2;
                else return luaL_error(L,"drawing text align must be left, center or right");
            }
            lua_pop(L,1);
            draw_rawfield(L,"text");luaL_checktype(L,-1,LUA_TSTRING);size_t length=0;const char* text=lua_tolstring(L,-1,&length);
            if(length>1024||memchr(text,0,length)||memchr(text,'\n',length)||memchr(text,'\r',length))return luaL_error(L,"drawing text must be one line with at most 256 UTF-16 characters");
            cmd->length=length?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,text,(int)length,cmd->text,256):0;
            if(length&&!cmd->length)return luaL_error(L,"drawing text must be valid UTF-8 with at most 256 UTF-16 characters");lua_pop(L,1);
        }else{
            draw_rawfield(L,"filled");if(!lua_isnil(L,-1))luaL_checktype(L,-1,LUA_TBOOLEAN);cmd->filled=lua_toboolean(L,-1);lua_pop(L,1);
            if(cmd->kind==3||cmd->kind==7){
                cmd->radius=draw_field(L,"radius",0,0,1,32768);
                if(cmd->kind==7){cmd->start=draw_number(L,"start",0,-360,360);cmd->sweep=draw_number(L,"sweep",360,-360,360);}
            }else if(cmd->kind==6){
                draw_rawfield(L,"points");size_t points=dense_array_count(L,lua_gettop(L),32,"polygon points");if(points<3)return luaL_error(L,"polygon needs 3 to 32 points");cmd->points_count=(int)points;
                for(size_t point=0;point<points;point++){lua_rawgeti(L,-1,(int)point+1);luaL_checktype(L,-1,LUA_TTABLE);cmd->points[point].x=draw_field(L,"x",0,0,-32768,32768);cmd->points[point].y=draw_field(L,"y",0,0,-32768,32768);lua_pop(L,1);}lua_pop(L,1);
            }else{
                cmd->x2=draw_field(L,"x2",0,0,-32768,32768);cmd->y2=draw_field(L,"y2",0,0,-32768,32768);
                if(cmd->kind!=0&&(cmd->x2<=cmd->x||cmd->y2<=cmd->y))return luaL_error(L,"drawing bounds must have positive width and height");
                if(cmd->kind==4){int maximum=min(cmd->x2-cmd->x,cmd->y2-cmd->y)/2;if(maximum<1)return luaL_error(L,"rounded rectangle is too small");cmd->radius=draw_field(L,"radius",1,min(maximum,8),1,maximum);}
                if(cmd->kind==5){cmd->value=draw_number(L,"value",0,0,1);cmd->background=draw_color(L,"background",RGB(40,40,40));}
                if(cmd->kind==8){draw_rawfield(L,"image");lua_draw_image* image=luaL_checkudata(L,-1,DRAW_IMAGE_META);if(!image->image||image->owner!=ctx)return luaL_error(L,"image is closed or belongs to another script");cmd->image=image->image;lua_pop(L,1);}
            }
        }
        lua_pop(L,1);
    }
    if(font_count){
        lua_newtable(L);int pins=lua_gettop(L);
        for(size_t i=0;i<count;i++){draw_command* cmd=&frame.drawing[i];if(cmd->kind!=2||!cmd->font)continue;int width,height;cmd->image=font_image(L,cmd->text,cmd->length,cmd->size,cmd->shadow,cmd->color,&width,&height);lua_rawseti(L,pins,(int)i+1);if(cmd->align==1)cmd->x-=width/2;else if(cmd->align==2)cmd->x-=width;cmd->x2=cmd->x+width;cmd->y2=cmd->y+height;cmd->kind=8;}
    }
    frame.drawing_count=(int)count;
    if(count&&!ctx->drawing){ctx->drawing=mob_overlay_create(1);if(!ctx->drawing)return luaL_error(L,"could not create drawing overlay");}
    if(ctx->drawing)mob_overlay_update(ctx->drawing,&frame);
    lua_pushinteger(L,(lua_Integer)count);return 1;
}
static int clear_esp(lua_State* L) {
    run_context* ctx=context(L);
    mob_overlay_destroy(ctx->overlay);ctx->overlay=NULL;
    return 0;
}
static void projection_helpers(lua_State* L) {
    run_context* ctx=context(L);
    if(!bundled_game_class(ctx,"catfood.runtime.v22.Projection","catfood/runtime/v22/Projection",catfood_projection_math,sizeof(catfood_projection_math))||
       !bundled_game_class(ctx,"catfood.runtime.v22.CameraSnapshot","catfood/runtime/v22/CameraSnapshot",catfood_camera_snapshot,sizeof(catfood_camera_snapshot)))luaL_error(L,"could not resolve camera projection helpers");
}
static jobject ranged_snapshot_result(lua_State* L,lua_Number distance,const char* name,const char* internal,const unsigned char* bytes,size_t size) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world)return NULL;
    jobject game=minecraft_instance(ctx);
    jclass player_type=(*env)->GetObjectClass(env,object);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=world_field&&player_type?(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE):NULL;
    if(!strcmp(name,"catfood.runtime.v22.MobQuery"))projection_helpers(L);
    jclass query=bundled_game_class(ctx,name,internal,bytes,size);
    jmethodID constructor=query?(*env)->GetMethodID(env,query,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;D)V"):NULL;
    jobject task=constructor&&game&&player_ref&&world_ref?(*env)->NewObject(env,query,constructor,game,player_ref,object,world_ref,world,(jdouble)distance):NULL;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);game_call_error(L,"could not initialize ranged query");return NULL;}
    int ok=0;jobject result=schedule_task(ctx,game,task,1,&ok);
    if(!ok||!result){game_call_error(L,"Minecraft ranged query failed or timed out");return NULL;}
    return result;
}
static int mob_esp(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!ctx->managed)return luaL_error(L,"mob ESP requires managed Execute");
    lua_Number distance=luaL_optnumber(L,1,64);
    if(!(distance>0&&distance<=128))return luaL_error(L,"mob ESP distance must be greater than zero and at most 128 blocks");
    jdoubleArray result=(jdoubleArray)ranged_snapshot_result(L,distance,"catfood.runtime.v22.MobQuery","catfood/runtime/v22/MobQuery",catfood_mob_query,sizeof(catfood_mob_query));
    mob_frame frame={0};
    if(!result){if(ctx->overlay)mob_overlay_update(ctx->overlay,&frame);lua_pushinteger(L,0);return 1;}
    jsize length=(*env)->GetArrayLength(env,result);
    if(length<2||length>2+MOB_OVERLAY_LIMIT*5||(length-2)%5)return luaL_error(L,"invalid mob ESP frame size");
    jdouble values[2+MOB_OVERLAY_LIMIT*5];(*env)->GetDoubleArrayRegion(env,result,0,length,values);
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"could not read mob ESP frame");}
    for(int i=0;i<length;i++)if(!isfinite(values[i]))return luaL_error(L,"invalid non-finite mob ESP frame");
    if(values[0]<0||values[0]>32768||values[1]<0||values[1]>32768||values[0]!=(int)values[0]||values[1]!=(int)values[1])return luaL_error(L,"invalid mob ESP viewport");
    frame.width=(int)values[0];frame.height=(int)values[1];frame.count=(length-2)/5;
    for(int i=0;i<frame.count;i++){
        double* box=values+2+i*5;
        if(box[0]<0||box[1]<0||box[2]>frame.width||box[3]>frame.height||box[2]<=box[0]||box[3]<=box[1]||box[4]<0||box[4]>128)return luaL_error(L,"invalid mob ESP box");
        frame.boxes[i]=(mob_box){box[0],box[1],box[2],box[3],box[4]};
    }
    if(frame.count&&!ctx->overlay){ctx->overlay=mob_overlay_create(0);if(!ctx->overlay)return luaL_error(L,"could not create mob ESP overlay");}
    if(ctx->overlay)mob_overlay_update(ctx->overlay,&frame);
    lua_pushinteger(L,frame.count);return 1;
}
static jclass entity_types_class(lua_State* L) {
    jclass type=bundled_game_class(context(L),"catfood.runtime.v26.EntityTypes","catfood/runtime/v26/EntityTypes",catfood_entity_types,sizeof(catfood_entity_types));
    if(!type)luaL_error(L,"could not resolve entity/block type helper");return type;
}
static void append_entity_types(lua_State* L,JNIEnv* env,jobjectArray identity) {
    if(!identity||(*env)->GetArrayLength(env,identity)!=2)luaL_error(L,"invalid entity type identity");
    jstring name=(jstring)(*env)->GetObjectArrayElement(env,identity,0),class_name=(jstring)(*env)->GetObjectArrayElement(env,identity,1);
    if(name){if(!push_java_string(L,env,name))luaL_error(L,"could not read entity type name");lua_setfield(L,-2,"type_name");(*env)->DeleteLocalRef(env,name);}
    if(!class_name||!push_java_string(L,env,class_name))luaL_error(L,"could not read entity class name");
    lua_setfield(L,-2,"class_name");(*env)->DeleteLocalRef(env,class_name);
}
static int push_living_snapshots(lua_State* L,jobjectArray result,int with_uuid) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!result){lua_pushnil(L);return 1;}
    jsize count=(*env)->GetArrayLength(env,result);
    if(count<0||count>128)return luaL_error(L,"invalid mob snapshot count");
    lua_createtable(L,count,0);
    for(int i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,result,i);
        if(!row||(*env)->GetArrayLength(env,row)!=(with_uuid?4:3))return luaL_error(L,"invalid living-entity snapshot record");
        jstring name=(jstring)(*env)->GetObjectArrayElement(env,row,0);
        jdoubleArray data=(jdoubleArray)(*env)->GetObjectArrayElement(env,row,1);
        if(!data||(*env)->GetArrayLength(env,data)!=13)return luaL_error(L,"invalid mob snapshot fields");
        double values[13];(*env)->GetDoubleArrayRegion(env,data,0,13,values);
        if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"could not read mob snapshot fields");}
        for(int j=0;j<13;j++)if(!isfinite(values[j]))return luaL_error(L,"non-finite mob snapshot field");
        if(values[0]<INT32_MIN||values[0]>INT32_MAX||values[0]!=(int)values[0]||values[4]<0||values[4]>128||values[5]<0||values[6]<0||values[7]>values[10]||values[8]>values[11]||values[9]>values[12])return luaL_error(L,"invalid mob snapshot values");
        lua_createtable(L,0,with_uuid?8:7);
        if(!name||!push_java_string(L,env,name))return luaL_error(L,with_uuid?"could not read player name":"could not read mob name");
        lua_setfield(L,-2,"name");
        if(with_uuid){
            jstring uuid=(jstring)(*env)->GetObjectArrayElement(env,row,2);
            if(!uuid||(*env)->GetStringLength(env,uuid)!=36||!push_java_string(L,env,uuid))return luaL_error(L,"could not read player UUID");
            lua_setfield(L,-2,"uuid");(*env)->DeleteLocalRef(env,uuid);
        }
        jobjectArray identity=(jobjectArray)(*env)->GetObjectArrayElement(env,row,with_uuid?3:2);
        append_entity_types(L,env,identity);(*env)->DeleteLocalRef(env,identity);
        const char* scalars[]={"id","distance","health","max_health"};const int indices[]={0,4,5,6};
        for(int j=0;j<4;j++){lua_pushnumber(L,values[indices[j]]);lua_setfield(L,-2,scalars[j]);}
        lua_createtable(L,0,3);const char* axes[]={"x","y","z"};
        for(int j=0;j<3;j++){lua_pushnumber(L,values[1+j]);lua_setfield(L,-2,axes[j]);}lua_setfield(L,-2,"position");
        lua_createtable(L,0,6);const char* bounds[]={"min_x","min_y","min_z","max_x","max_y","max_z"};
        for(int j=0;j<6;j++){lua_pushnumber(L,values[7+j]);lua_setfield(L,-2,bounds[j]);}lua_setfield(L,-2,"bounds");
        lua_rawseti(L,-2,i+1);
        (*env)->DeleteLocalRef(env,data);(*env)->DeleteLocalRef(env,name);(*env)->DeleteLocalRef(env,row);
    }
    return 1;
}
static int nearby_mobs(lua_State* L) {
    lua_Number distance=luaL_optnumber(L,1,64);
    if(!(distance>0&&distance<=128))return luaL_error(L,"mob query distance must be greater than zero and at most 128 blocks");
    entity_types_class(L);
    jobjectArray result=(jobjectArray)ranged_snapshot_result(L,distance,"catfood.runtime.v26.MobSnapshotQuery","catfood/runtime/v26/MobSnapshotQuery",catfood_mob_snapshot,sizeof(catfood_mob_snapshot));
    return push_living_snapshots(L,result,0);
}
static int nearby_players(lua_State* L) {
    entity_types_class(L);
    lua_Number distance=luaL_optnumber(L,1,64);
    if(!(distance>0&&distance<=128))return luaL_error(L,"player query distance must be greater than zero and at most 128 blocks");
    jobjectArray result=(jobjectArray)ranged_snapshot_result(L,distance,"catfood.runtime.v26.PlayerSnapshotQuery","catfood/runtime/v26/PlayerSnapshotQuery",catfood_player_snapshot,sizeof(catfood_player_snapshot));
    return push_living_snapshots(L,result,1);
}
static jobject scheduled_snapshot_result(lua_State* L,const char* name,const char* internal,const unsigned char* bytes,size_t size) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world)return NULL;
    jobject game=minecraft_instance(ctx);
    jclass player_type=(*env)->GetObjectClass(env,object);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=world_field&&player_type?(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE):NULL;
    jclass query=bundled_game_class(ctx,name,internal,bytes,size);
    jmethodID constructor=query?(*env)->GetMethodID(env,query,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;)V"):NULL;
    jobject task=constructor&&game&&player_ref&&world_ref?(*env)->NewObject(env,query,constructor,game,player_ref,object,world_ref,world):NULL;
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);game_call_error(L,"could not initialize Minecraft snapshot query");return NULL;}
    int ok=0;jobjectArray result=(jobjectArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok){game_call_error(L,"Minecraft snapshot query failed or timed out");return NULL;}
    return result;
}
static int item_nbt_query(lua_State* L,int container_read) {
    int kind=4;jint slot=0,window=-1;
    if(container_read){window=bounded_integer_argument(L,1,127,0);slot=bounded_integer_argument(L,2,32767,0);}
    else{
    if(!lua_isnoneornil(L,1))luaL_checktype(L,1,LUA_TSTRING);
    const char* source=luaL_optstring(L,1,"held");size_t length=lua_isnoneornil(L,1)?4:lua_objlen(L,1);
    kind=length==4&&!memcmp(source,"held",4)?0:length==9&&!memcmp(source,"inventory",9)?1:length==5&&!memcmp(source,"armor",5)?2:length==6&&!memcmp(source,"cursor",6)?3:-1;
    if(kind<0)return luaL_error(L,"NBT source must be held, inventory, armor or cursor");
    if(kind==1||kind==2)slot=bounded_integer_argument(L,2,kind==1?35:3,0);
    else if(!lua_isnoneornil(L,2))return luaL_error(L,"held and cursor NBT do not take a slot");
    }
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world){lua_pushnil(L);return 1;}
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);jobject container=NULL;
    if(container_read){
        const char* names[]={"bk","openContainer","f_25936683"};
        const char* signatures[]={"Lxi;","Lnet/minecraft/inventory/Container;","Lnet/minecraft/unmapped/C_46053237;"};
        jfieldID field=NULL;for(int i=0;i<3&&!field;i++){
            field=(*env)->GetFieldID(env,player_type,names[i],signatures[i]);
            if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);field=NULL;}
        }
        if(!field)return luaL_error(L,"could not resolve active container mapping");
        container=(*env)->GetObjectField(env,object,field);
        if((*env)->ExceptionCheck(env))return game_call_error(L,"could not read active container");
        if(!container){lua_pushnil(L);return 1;}
    }
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    nbt_copy_type(L);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v28.ItemNbtQuery","catfood/runtime/v28/ItemNbtQuery",catfood_item_nbt,sizeof(catfood_item_nbt));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;IILjava/lang/Object;I)V"):NULL;
    jobject task=ctor&&game&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world,(jint)kind,slot,container,window):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare item NBT query");
    int ok=0;jstring result=(jstring)schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft item NBT query failed or timed out");
    if(!result){lua_pushnil(L);return 1;}
    if(!push_java_string(L,env,result))return luaL_error(L,"could not copy item NBT");
    return 1;
}
static int item_nbt(lua_State* L) { return item_nbt_query(L,0); }
static int container_nbt(lua_State* L) { return item_nbt_query(L,1); }
static int project_points(lua_State* L) {
    int boxes=0;
    if(!lua_isnoneornil(L,2)){
        luaL_checktype(L,2,LUA_TSTRING);size_t length;const char* mode=lua_tolstring(L,2,&length);
        if(length==3&&!memcmp(mode,"box",3))boxes=1;
        else if(length!=5||memcmp(mode,"point",5))return luaL_error(L,"projection kind must be point or box");
    }
    int input_stride=boxes?6:3,output_stride=boxes?5:4;
    size_t count=dense_array_count(L,1,128,"projection objects");jdouble coordinates[768];
    const char* point_axes[]={"x","y","z"};const char* box_axes[]={"min_x","min_y","min_z","max_x","max_y","max_z"};
    const char** axes=boxes?box_axes:point_axes;
    for(size_t i=0;i<count;i++){
        lua_rawgeti(L,1,(int)i+1);luaL_checktype(L,-1,LUA_TTABLE);
        for(int axis=0;axis<input_stride;axis++){
            lua_getfield(L,-1,axes[axis]);lua_Number value=luaL_checknumber(L,-1);lua_pop(L,1);
            if(!(value>=-30000000&&value<=30000000))return luaL_error(L,"projection coordinates must be finite numbers from -30000000 to 30000000");
            coordinates[i*input_stride+axis]=value;
        }
        lua_pop(L,1);
        if(boxes)for(int axis=0;axis<3;axis++)if(coordinates[i*6+axis]>coordinates[i*6+3+axis])return luaL_error(L,"projection box minimum must not exceed maximum");
    }
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world){lua_pushnil(L);return 1;}
    projection_helpers(L);
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    jdoubleArray points=(*env)->NewDoubleArray(env,(jsize)(count*input_stride));
    if(points)(*env)->SetDoubleArrayRegion(env,points,0,(jsize)(count*input_stride),coordinates);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v24.ProjectionQuery","catfood/runtime/v24/ProjectionQuery",catfood_projection_query,sizeof(catfood_projection_query));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;[DZ)V"):NULL;
    jobject task=ctor&&game&&points&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world,points,(jboolean)boxes):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare world projection query");
    int ok=0;jdoubleArray result=(jdoubleArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft world projection failed or timed out");
    if(!result){lua_pushnil(L);return 1;}
    if((*env)->GetArrayLength(env,result)!=2+count*output_stride)return luaL_error(L,"invalid world projection result length");
    jdouble values[642];(*env)->GetDoubleArrayRegion(env,result,0,(jsize)(2+count*output_stride),values);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy world projection result");
    if(!(values[0]>0&&values[0]<=32768&&values[1]>0&&values[1]<=32768)||values[0]!=(int)values[0]||values[1]!=(int)values[1])return luaL_error(L,"invalid projection viewport");
    lua_createtable(L,0,3);lua_pushinteger(L,(int)values[0]);lua_setfield(L,-2,"width");lua_pushinteger(L,(int)values[1]);lua_setfield(L,-2,"height");
    lua_createtable(L,(int)count,0);
    for(size_t i=0;i<count;i++){
        double* row=values+2+i*output_stride;
        if(row[0]!=0&&row[0]!=1)return luaL_error(L,"invalid projection visibility flag");
        lua_createtable(L,0,output_stride);lua_pushboolean(L,row[0]!=0);lua_setfield(L,-2,"visible");
        if(row[0]){
            if(boxes){
                if(!(row[1]>=0&&row[2]>=0&&row[3]<=values[0]&&row[4]<=values[1]&&row[3]>row[1]&&row[4]>row[2]))return luaL_error(L,"invalid projected box coordinates");
                const char* names[]={"x","y","width","height"};double rect[]={row[1],row[2],row[3]-row[1],row[4]-row[2]};
                for(int axis=0;axis<4;axis++){lua_pushnumber(L,rect[axis]);lua_setfield(L,-2,names[axis]);}
            }else{
                if(!(row[1]>=0&&row[1]<=values[0]&&row[2]>=0&&row[2]<=values[1]&&row[3]>=0&&row[3]<=1))return luaL_error(L,"invalid projected point coordinates");
                const char* names[]={"x","y","depth"};for(int axis=0;axis<3;axis++){lua_pushnumber(L,row[1+axis]);lua_setfield(L,-2,names[axis]);}
            }
        }
        lua_rawseti(L,-2,(int)i+1);
    }
    lua_setfield(L,-2,boxes?"boxes":"points");return 1;
}
static int player_effects(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    jobjectArray result=(jobjectArray)scheduled_snapshot_result(L,"catfood.runtime.v34.EffectsQuery","catfood/runtime/v34/EffectsQuery",catfood_effects_query,sizeof(catfood_effects_query));
    if(!result){lua_pushnil(L);return 1;}
    jsize count=(*env)->GetArrayLength(env,result);
    if(count<0||count>256)return luaL_error(L,"invalid effect snapshot count");
    lua_createtable(L,count,0);int last_id=-1;
    for(int i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,result,i);
        if(!row||(*env)->GetArrayLength(env,row)!=2)return luaL_error(L,"invalid effect snapshot record");
        jstring name=(jstring)(*env)->GetObjectArrayElement(env,row,0);
        jintArray data=(jintArray)(*env)->GetObjectArrayElement(env,row,1);
        if(!data||(*env)->GetArrayLength(env,data)!=5)return luaL_error(L,"invalid effect snapshot fields");
        jint values[5];(*env)->GetIntArrayRegion(env,data,0,5,values);
        if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"could not read effect snapshot fields");}
        if(values[0]<=last_id||values[1]<0||values[2]<0||values[3]<0||values[3]>1||values[4]<0||values[4]>1)return luaL_error(L,"invalid effect snapshot values");
        last_id=values[0];lua_createtable(L,0,7);
        if(!name||!push_java_string(L,env,name))return luaL_error(L,"could not read effect name");
        lua_setfield(L,-2,"name");
        const char* fields[]={"id","amplifier","duration","ambient","particles"};
        for(int j=0;j<5;j++){if(j<3)lua_pushinteger(L,values[j]);else lua_pushboolean(L,values[j]);lua_setfield(L,-2,fields[j]);}
        lua_pushnumber(L,(lua_Number)values[1]+1);lua_setfield(L,-2,"level");
        lua_rawseti(L,-2,i+1);
        (*env)->DeleteLocalRef(env,data);(*env)->DeleteLocalRef(env,name);(*env)->DeleteLocalRef(env,row);
    }
    return 1;
}
static int target_entity(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    entity_types_class(L);
    jobjectArray result=(jobjectArray)scheduled_snapshot_result(L,"catfood.runtime.v48.TargetEntityQuery","catfood/runtime/v48/TargetEntityQuery",catfood_target_entity,sizeof(catfood_target_entity));
    if(!result){lua_pushnil(L);return 1;}
    if((*env)->GetArrayLength(env,result)!=3)return luaL_error(L,"invalid entity target record");
    jstring name=(jstring)(*env)->GetObjectArrayElement(env,result,0);
    jdoubleArray data=(jdoubleArray)(*env)->GetObjectArrayElement(env,result,1);
    if(!data||(*env)->GetArrayLength(env,data)!=14)return luaL_error(L,"invalid entity target fields");
    double values[14];(*env)->GetDoubleArrayRegion(env,data,0,14,values);
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);return game_call_error(L,"could not read entity target fields");}
    for(int i=0;i<14;i++)if(!isfinite(values[i]))return luaL_error(L,"non-finite entity target field");
    if(values[0]<INT32_MIN||values[0]>INT32_MAX||values[0]!=(int)values[0]||values[4]<0||values[5]>values[8]||values[6]>values[9]||values[7]>values[10])return luaL_error(L,"invalid entity target values");
    lua_createtable(L,0,5);
    if(!name||!push_java_string(L,env,name))return luaL_error(L,"could not read entity target name");
    lua_setfield(L,-2,"name");append_entity_types(L,env,(jobjectArray)(*env)->GetObjectArrayElement(env,result,2));lua_pushnumber(L,values[0]);lua_setfield(L,-2,"id");
    lua_pushnumber(L,values[4]);lua_setfield(L,-2,"distance");
    lua_createtable(L,0,3);const char* axes[]={"x","y","z"};
    for(int i=0;i<3;i++){lua_pushnumber(L,values[1+i]);lua_setfield(L,-2,axes[i]);}lua_setfield(L,-2,"position");
    lua_createtable(L,0,6);const char* bounds[]={"min_x","min_y","min_z","max_x","max_y","max_z"};
    for(int i=0;i<6;i++){lua_pushnumber(L,values[5+i]);lua_setfield(L,-2,bounds[i]);}lua_setfield(L,-2,"bounds");
    lua_createtable(L,0,3);for(int i=0;i<3;i++){lua_pushnumber(L,values[11+i]);lua_setfield(L,-2,axes[i]);}lua_setfield(L,-2,"hit_position");return 1;
}
static int push_copied_item(lua_State* L,JNIEnv* env,jstring name,const jint values[5]) {
    if(values[0]<0||values[2]<=0||values[3]<0||values[4]<0||values[4]>1)return luaL_error(L,"invalid copied item values");
    lua_createtable(L,0,7);
    if(!name||!push_java_string(L,env,name))return luaL_error(L,"could not read copied item name");
    lua_setfield(L,-2,"name");const char* fields[]={"count","damage","max_stack","max_damage","damageable"};
    for(int j=0;j<5;j++){if(j==4)lua_pushboolean(L,values[j]);else lua_pushinteger(L,values[j]);lua_setfield(L,-2,fields[j]);}
    if(values[4]){jlong remaining=(jlong)values[3]-values[1];if(remaining<0)remaining=0;if(remaining>values[3])remaining=values[3];lua_pushinteger(L,(lua_Integer)remaining);lua_setfield(L,-2,"durability");}
    return 1;
}
static int push_snapshot_item(lua_State* L,JNIEnv* env,jobjectArray row) {
    if(!row){lua_pushnil(L);return 1;}
    if((*env)->GetArrayLength(env,row)!=3)return luaL_error(L,"invalid inventory snapshot item");
    jstring name=(jstring)(*env)->GetObjectArrayElement(env,row,0);
    jintArray data=(jintArray)(*env)->GetObjectArrayElement(env,row,1);
    jobjectArray identity=(jobjectArray)(*env)->GetObjectArrayElement(env,row,2);
    if(!data||(*env)->GetArrayLength(env,data)!=5)return luaL_error(L,"invalid inventory snapshot metadata");
    jint values[5];(*env)->GetIntArrayRegion(env,data,0,5,values);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy inventory snapshot item");
    push_copied_item(L,env,name,values);append_item_identity(L,env,identity);
    (*env)->DeleteLocalRef(env,name);(*env)->DeleteLocalRef(env,data);(*env)->DeleteLocalRef(env,identity);return 1;
}
static void push_snapshot_slots(lua_State* L,JNIEnv* env,jobjectArray slots,int count) {
    if(!slots||(*env)->GetArrayLength(env,slots)!=count)luaL_error(L,"invalid inventory snapshot slot count");
    lua_createtable(L,count,0);int at=1;
    for(int i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,slots,i);
        if(row){push_snapshot_item(L,env,row);lua_pushinteger(L,i);lua_setfield(L,-2,"slot");lua_rawseti(L,-2,at++);(*env)->DeleteLocalRef(env,row);}
    }
}
static int player_snapshot(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!object){lua_pushnil(L);return 1;}
    item_data_type(L);
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v27.LocalPlayerQuery","catfood/runtime/v27/LocalPlayerQuery",catfood_local_player,sizeof(catfood_local_player));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;)V"):NULL;
    jobject task=ctor&&game&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare player snapshot");
    int ok=0;jobjectArray result=(jobjectArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok||!result)return game_call_error(L,"Minecraft player snapshot failed or timed out");
    if((*env)->GetArrayLength(env,result)!=5)return luaL_error(L,"invalid player snapshot");
    jstring name=(jstring)(*env)->GetObjectArrayElement(env,result,0),uuid=(jstring)(*env)->GetObjectArrayElement(env,result,1);
    jdoubleArray data=(jdoubleArray)(*env)->GetObjectArrayElement(env,result,2);
    jbooleanArray bits=(jbooleanArray)(*env)->GetObjectArrayElement(env,result,3);
    if(!name||!uuid||(*env)->GetStringLength(env,uuid)!=36||!data||!bits||(*env)->GetArrayLength(env,data)!=26||(*env)->GetArrayLength(env,bits)!=12)return luaL_error(L,"invalid player snapshot fields");
    jdouble values[26];jboolean flags[12];(*env)->GetDoubleArrayRegion(env,data,0,26,values);(*env)->GetBooleanArrayRegion(env,bits,0,12,flags);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy player snapshot");
    for(int i=0;i<26;i++)if(!isfinite(values[i]))return luaL_error(L,"non-finite player snapshot field");
    if(values[13]<0||values[13]>8||values[13]!=(int)values[13])return luaL_error(L,"invalid player snapshot selected slot");
    lua_createtable(L,0,34);
    if(!push_java_string(L,env,name))return luaL_error(L,"could not copy player snapshot name");lua_setfield(L,-2,"name");
    if(!push_java_string(L,env,uuid))return luaL_error(L,"could not copy player snapshot UUID");lua_setfield(L,-2,"uuid");
    const char* groups[]={"position","rotation","velocity","experience"};const int starts[]={0,3,5,16},counts[]={3,2,3,3};
    const char* axes[]={"x","y","z"};const char* angles[]={"yaw","pitch"};const char* xp[]={"level","total","progress"};
    for(int g=0;g<4;g++){
        const char** fields=g==1?angles:g==3?xp:axes;lua_createtable(L,0,counts[g]);
        for(int i=0;i<counts[g];i++){lua_pushnumber(L,values[starts[g]+i]);lua_setfield(L,-2,fields[i]);}lua_setfield(L,-2,groups[g]);
    }
    const char* scalars[]={"health","max_health","eye_height","food_level","saturation","selected_slot","dimension","armor","ticks_existed","hurt_time","fall_distance","air","absorption","item_use_ticks","item_use_remaining"};
    const int indices[]={8,9,10,11,12,13,14,15,19,20,21,22,23,24,25};
    for(int i=0;i<15;i++){lua_pushnumber(L,values[indices[i]]);lua_setfield(L,-2,scalars[i]);}
    const char* booleans[]={"on_ground","sprinting","sneaking","alive","in_water","in_lava","burning","creative","flying","allow_flying","using_item","sleeping"};
    for(int i=0;i<12;i++){lua_pushboolean(L,flags[i]);lua_setfield(L,-2,booleans[i]);}
    push_snapshot_item(L,env,(jobjectArray)(*env)->GetObjectArrayElement(env,result,4));lua_setfield(L,-2,"held_item");return 1;
}
static int inventory_snapshot(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!object){lua_pushnil(L);return 1;}
    item_data_type(L);
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v25.InventorySnapshotQuery","catfood/runtime/v25/InventorySnapshotQuery",catfood_inventory_snapshot,sizeof(catfood_inventory_snapshot));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;)V"):NULL;
    jobject task=ctor&&game&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare inventory snapshot");
    int ok=0;jobjectArray result=(jobjectArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok||!result)return game_call_error(L,"Minecraft inventory snapshot failed or timed out");
    if((*env)->GetArrayLength(env,result)!=5)return luaL_error(L,"invalid inventory snapshot");
    jintArray selected=(jintArray)(*env)->GetObjectArrayElement(env,result,0);
    if(!selected||(*env)->GetArrayLength(env,selected)!=1)return luaL_error(L,"invalid selected snapshot slot");
    jint value;(*env)->GetIntArrayRegion(env,selected,0,1,&value);
    if((*env)->ExceptionCheck(env)||value<0||value>8)return luaL_error(L,"invalid selected snapshot slot");
    lua_createtable(L,0,5);lua_pushinteger(L,value);lua_setfield(L,-2,"selected_slot");
    const char* names[]={"inventory","armor","held_item","cursor_item"};
    for(int i=0;i<4;i++){
        jobjectArray part=(jobjectArray)(*env)->GetObjectArrayElement(env,result,i+1);
        if(i<2)push_snapshot_slots(L,env,part,i==0?36:4);else push_snapshot_item(L,env,part);
        lua_setfield(L,-2,names[i]);if(part)(*env)->DeleteLocalRef(env,part);
    }
    return 1;
}
static int player_cursor_item(lua_State* L) {
    JNIEnv* env=context(L)->env;
    item_data_type(L);
    jobjectArray result=(jobjectArray)scheduled_snapshot_result(L,"catfood.runtime.v25.CursorQuery","catfood/runtime/v25/CursorQuery",catfood_cursor_query,sizeof(catfood_cursor_query));
    if(!result){lua_pushnil(L);return 1;}
    return push_snapshot_item(L,env,result);
}
static int active_container(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    item_data_type(L);
    jobjectArray result=(jobjectArray)scheduled_snapshot_result(L,"catfood.runtime.v25.ContainerQuery","catfood/runtime/v25/ContainerQuery",catfood_container_query,sizeof(catfood_container_query));
    if(!result){lua_pushnil(L);return 1;}
    if((*env)->GetArrayLength(env,result)!=2)return luaL_error(L,"invalid container snapshot");
    jintArray window=(jintArray)(*env)->GetObjectArrayElement(env,result,0);
    jobjectArray slots=(jobjectArray)(*env)->GetObjectArrayElement(env,result,1);
    if(!window||!slots||(*env)->GetArrayLength(env,window)!=1)return luaL_error(L,"invalid container snapshot fields");
    jint window_id;(*env)->GetIntArrayRegion(env,window,0,1,&window_id);
    jsize count=(*env)->GetArrayLength(env,slots);
    if((*env)->ExceptionCheck(env)||window_id<0||count<0||count>128)return luaL_error(L,"invalid container snapshot values");
    lua_createtable(L,0,2);lua_pushinteger(L,window_id);lua_setfield(L,-2,"window_id");lua_createtable(L,count,0);
    for(int i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,slots,i);
        if(!row||(*env)->GetArrayLength(env,row)!=2)return luaL_error(L,"invalid container slot record");
        jintArray data=(jintArray)(*env)->GetObjectArrayElement(env,row,0);
        jobjectArray item=(jobjectArray)(*env)->GetObjectArrayElement(env,row,1);
        if(!data||(*env)->GetArrayLength(env,data)!=1)return luaL_error(L,"invalid container slot fields");
        jint slot;(*env)->GetIntArrayRegion(env,data,0,1,&slot);
        if((*env)->ExceptionCheck(env)||slot<0)return luaL_error(L,"invalid container slot ID");
        lua_createtable(L,0,2);lua_pushinteger(L,slot);lua_setfield(L,-2,"slot");
        push_snapshot_item(L,env,item);lua_setfield(L,-2,"item");
        lua_rawseti(L,-2,i+1);(*env)->DeleteLocalRef(env,data);if(item)(*env)->DeleteLocalRef(env,item);(*env)->DeleteLocalRef(env,row);
    }
    lua_setfield(L,-2,"slots");return 1;
}
static int world_snapshot(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    jlongArray result=(jlongArray)scheduled_snapshot_result(L,"catfood.runtime.v34.WorldQuery","catfood/runtime/v34/WorldQuery",catfood_world_query,sizeof(catfood_world_query));
    if(!result){lua_pushnil(L);return 1;}
    if((*env)->GetArrayLength(env,result)!=6)return luaL_error(L,"invalid world snapshot size");
    jlong values[6];(*env)->GetLongArrayRegion(env,result,0,6,values);
    if((*env)->ExceptionCheck(env))return luaL_error(L,"could not read world snapshot fields");
    for(int i=0;i<2;i++)if(values[i]>9007199254740991LL||values[i]< -9007199254740991LL)return luaL_error(L,"world time exceeds Lua's exact integer range");
    for(int i=2;i<5;i++)if(values[i]<0||values[i]>1)return luaL_error(L,"invalid world snapshot flags");
    if(values[5]<0||values[5]>3)return luaL_error(L,"invalid world snapshot difficulty");
    lua_createtable(L,0,6);const char* fields[]={"time","total_time","raining","thundering","daytime"};
    for(int i=0;i<5;i++){if(i<2)lua_pushnumber(L,(lua_Number)values[i]);else lua_pushboolean(L,(int)values[i]);lua_setfield(L,-2,fields[i]);}
    const char* labels[]={"peaceful","easy","normal","hard"};
    lua_createtable(L,0,2);lua_pushinteger(L,(lua_Integer)values[5]);lua_setfield(L,-2,"id");
    lua_pushstring(L,labels[values[5]]);lua_setfield(L,-2,"name");lua_setfield(L,-2,"difficulty");return 1;
}
static jint block_coordinate(lua_State* L,int index,int axis) {
    lua_Number value=luaL_checknumber(L,index);
    int minimum=axis==1?0:-30000000,maximum=axis==1?255:29999999;
    if(!(value>=minimum&&value<=maximum)||value!=(int)value)luaL_error(L,"block coordinates must be integers: x/z -30000000 to 29999999, y 0 to 255");
    return (jint)value;
}
static void read_block_coordinates(lua_State* L,jint coordinates[3]) {
    for(int i=0;i<3;i++)coordinates[i]=block_coordinate(L,i+1,i);
}
static int push_block_entity_record(lua_State* L,JNIEnv* env,jobjectArray result,const jint coordinates[3],int include_nbt) {
    if((*env)->GetArrayLength(env,result)!=3)return luaL_error(L,"invalid block entity snapshot");
    jstring id=(jstring)(*env)->GetObjectArrayElement(env,result,0),name=(jstring)(*env)->GetObjectArrayElement(env,result,1),nbt=(jstring)(*env)->GetObjectArrayElement(env,result,2);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not read block entity snapshot");
    lua_createtable(L,0,6);const char* axes[]={"x","y","z"};
    for(int i=0;i<3;i++){lua_pushinteger(L,coordinates[i]);lua_setfield(L,-2,axes[i]);}
    if(id){if(!push_java_string(L,env,id))return luaL_error(L,"could not copy block entity type identifier");lua_setfield(L,-2,"type_id");}
    if(!name||!push_java_string(L,env,name))return luaL_error(L,"could not copy block entity class name");lua_setfield(L,-2,"class_name");
    if(include_nbt&&!nbt)return luaL_error(L,"missing block entity NBT snapshot");
    if(nbt){if(!push_java_string(L,env,nbt))return luaL_error(L,"could not copy block entity NBT");lua_setfield(L,-2,"nbt");}
    (*env)->DeleteLocalRef(env,id);(*env)->DeleteLocalRef(env,name);(*env)->DeleteLocalRef(env,nbt);return 1;

}
static int block_entity(lua_State* L) {
    jint coordinates[3];read_block_coordinates(L,coordinates);
    int include_nbt=0;if(!lua_isnoneornil(L,4)){luaL_checktype(L,4,LUA_TBOOLEAN);include_nbt=lua_toboolean(L,4);}
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world){lua_pushnil(L);return 1;}
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    jclass type=block_entity_type(L);
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;IIIZ)V"):NULL;
    jobject task=ctor&&game&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world,coordinates[0],coordinates[1],coordinates[2],(jboolean)include_nbt):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare block entity query");
    int ok=0;jobjectArray result=(jobjectArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft block entity query failed or timed out");
    if(!result){lua_pushnil(L);return 1;}
    return push_block_entity_record(L,env,result,coordinates,include_nbt);
}
static int block_entities(lua_State* L) {
    lua_Number distance=luaL_optnumber(L,1,64);
    if(!(distance>0&&distance<=128))return luaL_error(L,"block entity radius must be greater than zero and at most 128");
    block_entity_type(L);JNIEnv* env=context(L)->env;
    jobjectArray result=(jobjectArray)ranged_snapshot_result(L,distance,"catfood.runtime.v29.BlockEntitiesQuery","catfood/runtime/v29/BlockEntitiesQuery",catfood_block_entities,sizeof(catfood_block_entities));
    if(!result){lua_pushnil(L);return 1;}
    if((*env)->GetArrayLength(env,result)!=3)return luaL_error(L,"invalid block entity list snapshot");
    jobjectArray rows=(jobjectArray)(*env)->GetObjectArrayElement(env,result,0),positions=(jobjectArray)(*env)->GetObjectArrayElement(env,result,1);
    jdoubleArray distances=(jdoubleArray)(*env)->GetObjectArrayElement(env,result,2);
    if(!rows||!positions||!distances)return luaL_error(L,"missing block entity list fields");
    jsize count=(*env)->GetArrayLength(env,rows);
    if(count>128||(*env)->GetArrayLength(env,positions)!=count||(*env)->GetArrayLength(env,distances)!=count)return luaL_error(L,"invalid block entity list length");
    jdouble values[128];(*env)->GetDoubleArrayRegion(env,distances,0,count,values);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy block entity distances");
    lua_createtable(L,count,0);
    for(int i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,rows,i);jintArray position=(jintArray)(*env)->GetObjectArrayElement(env,positions,i);
        if(!row||!position||(*env)->GetArrayLength(env,position)!=3||!(values[i]>=0&&values[i]<=128)||(i&&values[i]<values[i-1]))return luaL_error(L,"invalid block entity list row");
        jint coordinates[3];(*env)->GetIntArrayRegion(env,position,0,3,coordinates);
        if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy block entity position");
        push_block_entity_record(L,env,row,coordinates,0);lua_pushnumber(L,values[i]);lua_setfield(L,-2,"distance");lua_rawseti(L,-2,i+1);
        (*env)->DeleteLocalRef(env,row);(*env)->DeleteLocalRef(env,position);
    }
    return 1;
}
static int environment_at(lua_State* L,int light_only) {
    jint coordinates[3];read_block_coordinates(L,coordinates);
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world){lua_pushnil(L);return 1;}
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v38.EnvironmentQuery","catfood/runtime/v38/EnvironmentQuery",catfood_environment_query,sizeof(catfood_environment_query));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;IIIZ)V"):NULL;
    jobject task=ctor&&game&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world,coordinates[0],coordinates[1],coordinates[2],(jboolean)light_only):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare environment query");
    int ok=0;jobjectArray result=(jobjectArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft environment query failed or timed out");
    if(!result){lua_pushnil(L);return 1;}
    if((*env)->GetArrayLength(env,result)!=3)return luaL_error(L,"invalid environment snapshot");
    jintArray data=(jintArray)(*env)->GetObjectArrayElement(env,result,0);
    if(!data||(*env)->GetArrayLength(env,data)!=1)return luaL_error(L,"invalid environment numeric fields");
    jint value;(*env)->GetIntArrayRegion(env,data,0,1,&value);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy environment fields");
    if(light_only){
        if(value<0||value>15)return luaL_error(L,"invalid combined light value");
        lua_pushinteger(L,value);return 1;
    }
    jstring name=(jstring)(*env)->GetObjectArrayElement(env,result,1);
    jdoubleArray climate=(jdoubleArray)(*env)->GetObjectArrayElement(env,result,2);
    if(!climate||(*env)->GetArrayLength(env,climate)!=2)return luaL_error(L,"invalid biome climate fields");
    jdouble values[2];(*env)->GetDoubleArrayRegion(env,climate,0,2,values);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy biome climate fields");
    if(!isfinite(values[0])||!isfinite(values[1]))return luaL_error(L,"non-finite biome details");
    lua_createtable(L,0,4);
    if(!name||!push_java_string(L,env,name))return luaL_error(L,"could not decode biome name");
    lua_setfield(L,-2,"name");lua_pushinteger(L,value);lua_setfield(L,-2,"id");
    lua_pushnumber(L,values[0]);lua_setfield(L,-2,"temperature");lua_pushnumber(L,values[1]);lua_setfield(L,-2,"rainfall");return 1;
}
static int biome_at(lua_State* L) { return environment_at(L,0); }
static int light_at(lua_State* L) { return environment_at(L,1); }
static int push_block_record(lua_State* L,JNIEnv* env,jobjectArray result,const jint coordinates[3],int include_properties) {
    if((*env)->GetArrayLength(env,result)!=4)return luaL_error(L,"invalid block snapshot");
    jintArray data=(jintArray)(*env)->GetObjectArrayElement(env,result,0);
    jstring name=(jstring)(*env)->GetObjectArrayElement(env,result,1),registry=(jstring)(*env)->GetObjectArrayElement(env,result,2);
    jobjectArray properties=(jobjectArray)(*env)->GetObjectArrayElement(env,result,3);
    if(!data||!name||!registry||(*env)->GetArrayLength(env,data)!=2)return luaL_error(L,"invalid block snapshot fields");
    jint values[2];(*env)->GetIntArrayRegion(env,data,0,2,values);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy block snapshot");
    lua_createtable(L,0,8);const char* axes[]={"x","y","z"};
    for(int i=0;i<3;i++){lua_pushinteger(L,coordinates[i]);lua_setfield(L,-2,axes[i]);}
    lua_pushinteger(L,values[0]);lua_setfield(L,-2,"id");lua_pushinteger(L,values[1]);lua_setfield(L,-2,"metadata");
    if(!push_java_string(L,env,name))return luaL_error(L,"could not decode block name");lua_setfield(L,-2,"name");
    if(!push_java_string(L,env,registry))return luaL_error(L,"could not copy block registry name");lua_setfield(L,-2,"registry_name");
    if(include_properties){
        if(!properties)return luaL_error(L,"missing block property snapshot");
        jsize count=(*env)->GetArrayLength(env,properties);if(count>64)return luaL_error(L,"too many block properties");
        lua_createtable(L,0,count);
        for(int i=0;i<count;i++){
            jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,properties,i);
            if(!row||(*env)->GetArrayLength(env,row)!=2)return luaL_error(L,"invalid block property record");
            jstring key=(jstring)(*env)->GetObjectArrayElement(env,row,0),value=(jstring)(*env)->GetObjectArrayElement(env,row,1);
            if(!key||!value||!push_java_string(L,env,key)||!push_java_string(L,env,value))return luaL_error(L,"could not copy block properties");
            lua_rawset(L,-3);(*env)->DeleteLocalRef(env,key);(*env)->DeleteLocalRef(env,value);(*env)->DeleteLocalRef(env,row);
        }
        lua_setfield(L,-2,"properties");
    }
    (*env)->DeleteLocalRef(env,data);(*env)->DeleteLocalRef(env,name);(*env)->DeleteLocalRef(env,registry);
    if(properties)(*env)->DeleteLocalRef(env,properties);
    return 1;
}
static int block_at(lua_State* L) {
    jint coordinates[3];read_block_coordinates(L,coordinates);
    int include_properties=0;if(!lua_isnoneornil(L,4)){luaL_checktype(L,4,LUA_TBOOLEAN);include_properties=lua_toboolean(L,4);}
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world){lua_pushnil(L);return 1;}
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    entity_types_class(L);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v35.BlockQuery","catfood/runtime/v35/BlockQuery",catfood_block_query,sizeof(catfood_block_query));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;IIIZ)V"):NULL;
    jobject task=ctor&&game&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world,coordinates[0],coordinates[1],coordinates[2],(jboolean)include_properties):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare block query");
    int ok=0;jobjectArray result=(jobjectArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft block query failed or timed out");
    if(!result){lua_pushnil(L);return 1;}
    return push_block_record(L,env,result,coordinates,include_properties);
}
static int blocks_at(lua_State* L) {
    size_t count=dense_array_count(L,1,128,"block positions");jint coordinates[384];
    int include_properties=0;if(!lua_isnoneornil(L,2)){luaL_checktype(L,2,LUA_TBOOLEAN);include_properties=lua_toboolean(L,2);}
    const char* axes[]={"x","y","z"};
    for(size_t i=0;i<count;i++){
        lua_rawgeti(L,1,(int)i+1);luaL_checktype(L,-1,LUA_TTABLE);
        for(int axis=0;axis<3;axis++){
            lua_getfield(L,-1,axes[axis]);coordinates[i*3+axis]=block_coordinate(L,-1,axis);lua_pop(L,1);
        }
        lua_pop(L,1);
    }
    run_context* ctx=context(L);JNIEnv* env=ctx->env;jobject object=NULL;jfieldID world_field=NULL;
    jobject world=query_world(L,&object,&world_field);
    if(!world){lua_pushnil(L);return 1;}
    jobject game=minecraft_instance(ctx);jclass player_type=(*env)->GetObjectClass(env,object);
    jfieldID player_field=local_player_field(env,ctx->minecraft);
    jobject player_ref=player_field?(*env)->ToReflectedField(env,ctx->minecraft,player_field,JNI_FALSE):NULL;
    jobject world_ref=(*env)->ToReflectedField(env,player_type,world_field,JNI_FALSE);
    entity_types_class(L);
    bundled_game_class(ctx,"catfood.runtime.v35.BlockQuery","catfood/runtime/v35/BlockQuery",catfood_block_query,sizeof(catfood_block_query));
    jintArray points=(*env)->NewIntArray(env,(jsize)(count*3));
    if(points)(*env)->SetIntArrayRegion(env,points,0,(jsize)(count*3),coordinates);
    jclass type=bundled_game_class(ctx,"catfood.runtime.v43.BlocksQuery","catfood/runtime/v43/BlocksQuery",catfood_blocks_query,sizeof(catfood_blocks_query));
    jmethodID ctor=type?(*env)->GetMethodID(env,type,"<init>","(Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;Ljava/lang/reflect/Field;Ljava/lang/Object;[IZ)V"):NULL;
    jobject task=ctor&&game&&points&&player_ref&&world_ref?(*env)->NewObject(env,type,ctor,game,player_ref,object,world_ref,world,points,(jboolean)include_properties):NULL;
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not prepare block batch");
    int ok=0;jobjectArray result=(jobjectArray)schedule_task(ctx,game,task,1,&ok);
    if(!ok)return game_call_error(L,"Minecraft block batch failed or timed out");
    if(!result||(*env)->GetArrayLength(env,result)!=(jsize)count)return luaL_error(L,"invalid block batch result");
    lua_createtable(L,(int)count,0);
    for(size_t i=0;i<count;i++){
        jobjectArray row=(jobjectArray)(*env)->GetObjectArrayElement(env,result,(jsize)i);
        if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy block batch row");
        if(row){push_block_record(L,env,row,coordinates+i*3,include_properties);(*env)->DeleteLocalRef(env,row);}
        else lua_pushboolean(L,0);
        lua_rawseti(L,-2,(int)i+1);
    }
    return 1;
}
static int target_block(lua_State* L) {
    lua_Number distance=luaL_optnumber(L,1,5);
    if(!(distance>0&&distance<=128))return luaL_error(L,"target distance must be greater than 0 and at most 128 blocks");
    jobjectArray result=(jobjectArray)ranged_snapshot_result(L,distance,"catfood.runtime.v48.TargetBlockQuery","catfood/runtime/v48/TargetBlockQuery",catfood_target_block_query,sizeof(catfood_target_block_query));
    if(!result){lua_pushnil(L);return 1;}
    JNIEnv* env=context(L)->env;jsize count=(*env)->GetArrayLength(env,result);if(!count){lua_pushnil(L);return 1;}if(count!=3)return luaL_error(L,"invalid target block snapshot");
    jintArray block=(jintArray)(*env)->GetObjectArrayElement(env,result,0);jdoubleArray point=(jdoubleArray)(*env)->GetObjectArrayElement(env,result,1);jstring face=(jstring)(*env)->GetObjectArrayElement(env,result,2);
    if(!block||!point||!face||(*env)->GetArrayLength(env,block)!=3||(*env)->GetArrayLength(env,point)!=3)return luaL_error(L,"invalid target block fields");
    jint values[3];double hit[3];(*env)->GetIntArrayRegion(env,block,0,3,values);(*env)->GetDoubleArrayRegion(env,point,0,3,hit);
    if((*env)->ExceptionCheck(env))return game_call_error(L,"could not copy target block snapshot");
    lua_createtable(L,0,5);const char* axes[]={"x","y","z"};
    for(int i=0;i<3;i++){lua_pushinteger(L,values[i]);lua_setfield(L,-2,axes[i]);}
    if(!push_java_string(L,env,face))return luaL_error(L,"could not copy target block face");lua_setfield(L,-2,"face");
    lua_createtable(L,0,3);for(int i=0;i<3;i++){if(!isfinite(hit[i]))return luaL_error(L,"non-finite block hit vector");lua_pushnumber(L,hit[i]);lua_setfield(L,-2,axes[i]);}lua_setfield(L,-2,"hit_position");
    return 1;
}
static int world_scoreboard(lua_State* L);
static int tab_list(lua_State* L);
static int server_info(lua_State* L);
static int display_settings(lua_State* L);
static int display_translate(lua_State* L);
static int world_raycast(lua_State* L);
static int item_icon(lua_State* L);
static int recipe_snapshot(lua_State* L);
static const luaL_Reg game_functions[]={
    {"scoreboard",world_scoreboard},
    {"tab_list",tab_list},{"server",server_info},
    {"settings",display_settings},{"translate",display_translate},
    {"raycast",world_raycast},
    {"item_icon",item_icon},
    {"recipes",recipe_snapshot},
    {"player_name",player_name},{"in_world",in_world},{"position",player_position},
    {"health",player_health},{"rotation",player_rotation},{"velocity",player_velocity},
    {"on_ground",player_on_ground},{"food_level",player_food_level},{"selected_slot",player_selected_slot},
    {"saturation",player_saturation},
    {"fall_distance",player_fall_distance},{"air",player_air},
    {"absorption",player_absorption},{"using_item",player_using_item},
    {"item_use_ticks",player_item_use_ticks},{"item_use_remaining",player_item_use_remaining},{"sleeping",player_sleeping},
    {"creative",player_creative},{"flying",player_flying},{"allow_flying",player_allow_flying},
    {"held_item",player_held_item},{"dimension",player_dimension},{"sprinting",player_sprinting},
    {"inventory_slot",inventory_slot},
    {"armor_slot",armor_slot},
    {"player_uuid",player_uuid},{"max_health",player_max_health},{"eye_height",player_eye_height},
    {"alive",player_alive},{"in_water",player_in_water},{"in_lava",player_in_lava},{"burning",player_burning},
    {"ticks_existed",player_ticks_existed},{"hurt_time",player_hurt_time},
    {"sneaking",player_sneaking},{"armor",player_armor},{"experience",player_experience},
    {"world_time",world_time},{"fps",client_fps},{"chat",send_chat},
    {"game_focused",client_game_focused},{"screen_open",client_screen_open},{"key_down",client_key_down},
    {"paused",client_paused},{"singleplayer",client_singleplayer},{"daytime",world_daytime},{"difficulty",world_difficulty},
    {"effects",player_effects},
    {"target_entity",target_entity},
    {"hud_message",hud_message},
    {"container",active_container},
    {"world",world_snapshot},
    {"players",nearby_players},
    {"mouse_down",client_mouse_down},
    {"window_focused",client_window_focused},
    {"window",client_window},
    {"swing_hand",player_swing_hand},{"set_sprinting",player_set_sprinting},{"set_rotation",player_set_rotation},
    {"click_slot",container_click},{"quick_move",container_quick_move},{"swap_hotbar",container_swap_hotbar},
    {"block_entities",block_entities},{"block_entity",block_entity},{"player",player_snapshot},{"cursor_item",player_cursor_item},{"item_nbt",item_nbt},{"container_nbt",container_nbt},{"inventory_snapshot",inventory_snapshot},{"project",project_points},
    {"type_gui",gui_type},{"click_gui",gui_click},{"close_container",container_close},{"use_item",use_item},{"interact_block",interact_block},{"stop_using_item",stop_using_item},{"interact_entity",interact_entity},{"attack_entity",attack_entity},{"drop_item",drop_item},{"open_inventory",open_inventory},{"client",client_snapshot},{"screen",client_screen},{"draw",draw_frame},{"clear_draw",clear_draw},{"measure_text",measure_text},{"load_image",load_image},
    {"world_total_time",world_total_time},{"raining",world_raining},{"thundering",world_thundering},
    {"select_slot",select_slot},{"local_message",local_message},
    {"block",block_at},{"blocks",blocks_at},{"target_block",target_block},{"biome",biome_at},{"light",light_at},
    {"mob_esp",mob_esp},{"clear_esp",clear_esp},{"mobs",nearby_mobs},{NULL,NULL}
};
static int protected_game_call(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(stopped(ctx))return luaL_error(L,"script unloaded");
    ctx->game_error[0]=0;
    int arguments=lua_gettop(L);
    if(env&&(*env)->PushLocalFrame(env,64)!=JNI_OK){
        if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
        return luaL_error(L,"could not allocate Minecraft API reference frame");
    }
    lua_pushvalue(L,lua_upvalueindex(1));lua_insert(L,1);
    int result=lua_pcall(L,arguments,LUA_MULTRET,0);
    int pending=env&&(*env)->ExceptionCheck(env);
    if(env){
        if(pending)capture_java_exception(ctx);
        (*env)->PopLocalFrame(env,NULL);
    }
    if(pending&&!result)return game_call_error(L,"Minecraft API call failed");
    if(pending&&result==LUA_ERRRUN&&lua_type(L,-1)==LUA_TSTRING){
        lua_pushfstring(L,"%s: %s",lua_tostring(L,-1),ctx->game_error);lua_replace(L,-2);
    }
    if(stopped(ctx))return luaL_error(L,"script unloaded");
    if(result)return lua_error(L);
    return lua_gettop(L);
}
static int runtime_functions(lua_State* L) {
    lua_newtable(L);
    int result=lua_gettop(L);
    lua_getglobal(L,"mc");int count=0;
    if(lua_istable(L,-1)){
        lua_pushnil(L);
        while(lua_next(L,-2)){
            if(lua_type(L,-2)==LUA_TSTRING&&lua_isfunction(L,-1)){
                lua_pushfstring(L,"mc.%s",lua_tostring(L,-2));lua_rawseti(L,result,++count);
            }
            lua_pop(L,1);
        }
    }
    lua_pop(L,1);
    return 1;
}
static int runtime_has(lua_State* L) {
    const char* name=luaL_checkstring(L,1);
    int found=0;
    const char* module=!strncmp(name,"mc.",3)?"mc":!strncmp(name,"http.",5)?"http":!strncmp(name,"socket.",7)?"socket":!strncmp(name,"fs.",3)?"fs":!strncmp(name,"config.",7)?"config":!strncmp(name,"packets.",8)?"packets":!strncmp(name,"registry.",9)?"registry":!strncmp(name,"sound.",6)?"sound":!strncmp(name,"data.",5)?"data":!strncmp(name,"input.",6)?"input":!strncmp(name,"compression.",12)?"compression":!strncmp(name,"events.",7)?"events":NULL;
    if(module&&lua_objlen(L,1)==strlen(name)){
        lua_getglobal(L,module);
        if(lua_istable(L,-1)){lua_getfield(L,-1,name+strlen(module)+1);found=lua_isfunction(L,-1);lua_pop(L,1);}
        lua_pop(L,1);
    }
    lua_pushboolean(L,found);return 1;
}
static int traceback(lua_State* L) {
    const char* message=lua_tostring(L,1);
    luaL_traceback(L,L,message?message:"script raised a non-string error",1);
    return 1;
}
static int start_main_task(lua_State* L);
static int execute_chunk(lua_State* L) {
    run_context* ctx=context(L);
    if(stopped(ctx))return luaL_error(L,"script unloaded");
    if(luaL_loadbufferx(L,ctx->source,ctx->source_length,"Catfood","t"))return lua_error(L);
    if(ctx->managed)return start_main_task(L);
    lua_call(L,0,0);
    return 0;
}
#include "network_bindings.h"
#include "storage_bindings.h"
#include "packet_bindings.h"
#include "resource_bindings.h"
#include "data_bindings.h"
#include "compression_bindings.h"
#include "input_bindings.h"
#include "world_data_bindings.h"
#include "display_bindings.h"
#include "raycast_bindings.h"
#include "font_bindings.h"
#include "item_icon_bindings.h"
#include "status_bindings.h"
#include "managed_runtime.h"
static int initialize_and_run(lua_State* L) {
    run_context* ctx=(run_context*)lua_touserdata(L,1);
    lua_pushlightuserdata(L,&context_registry_key);lua_pushlightuserdata(L,ctx);lua_rawset(L,LUA_REGISTRYINDEX);
    /* Keep unref allocation-free when a script reaches its memory quota. */
    lua_rawgeti(L,LUA_REGISTRYINDEX,0);if(lua_isnil(L,-1)){lua_pushinteger(L,0);lua_rawseti(L,LUA_REGISTRYINDEX,0);}lua_pop(L,1);
    lua_pushlightuserdata(L,&task_registry_key);lua_newtable(L);lua_newtable(L);
    lua_pushliteral(L,"k");lua_setfield(L,-2,"__mode");lua_setmetatable(L,-2);lua_rawset(L,LUA_REGISTRYINDEX);
    luaJIT_setmode(L,0,LUAJIT_MODE_ENGINE|LUAJIT_MODE_OFF);
    lua_pushcfunction(L,luaopen_base);lua_call(L,0,0);
    /* Lua wrappers preserve LuaJIT's yieldable protected calls. */
    const char protected_calls[]="local check=...; local p,x=pcall,xpcall; local function done(...) check(); return ... end; pcall=function(...) return done(p(...)) end; xpcall=function(...) return done(x(...)) end";
    if(luaL_loadbufferx(L,protected_calls,sizeof(protected_calls)-1,"Catfood protected calls","t"))return lua_error(L);
    lua_pushcfunction(L,check_budget);lua_call(L,1,0);
    lua_getglobal(L,"load");lua_pushcclosure(L,text_load,1);
    lua_pushvalue(L,-1);lua_setglobal(L,"load");lua_setglobal(L,"loadstring");
    lua_getglobal(L,"coroutine");wrap_protected_call(L,"resume");wrap_protected_call(L,"wrap");lua_pop(L,1);
    lua_pushnil(L);lua_setglobal(L,"dofile");
    lua_pushnil(L);lua_setglobal(L,"loadfile");
    lua_pushnil(L);lua_setglobal(L,"newproxy");
    lua_pushcfunction(L,luaopen_string);lua_call(L,0,0);
    lua_pushcfunction(L,luaopen_table);lua_call(L,0,0);
    lua_pushcfunction(L,luaopen_math);lua_call(L,0,0);
    lua_pushcfunction(L,luaopen_bit);lua_call(L,0,0);
    lua_pushcfunction(L,luaopen_os);lua_call(L,0,0);
    lua_getglobal(L,"os");
    const char* removed[]={"execute","exit","getenv","remove","rename","setlocale","tmpname",NULL};
    for(int i=0;removed[i];i++){lua_pushnil(L);lua_setfield(L,-2,removed[i]);}
    lua_pop(L,1);
    lua_pushcfunction(L,catfood_print);lua_setglobal(L,"print");
    luaL_register(L,"mc",game_functions);
    for(const luaL_Reg* entry=game_functions;entry->name;entry++){
        lua_getfield(L,-1,entry->name);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,entry->name);
    }
    lua_pop(L,1);
    lua_newtable(L);
    lua_pushinteger(L,CATFOOD_API_VERSION);lua_setfield(L,-2,"api_version");
    lua_pushliteral(L,CATFOOD_RUNTIME_VERSION);lua_setfield(L,-2,"version");
    lua_pushcfunction(L,runtime_functions);lua_setfield(L,-2,"functions");
    lua_pushcfunction(L,runtime_has);lua_setfield(L,-2,"has");
    lua_pushcfunction(L,register_tick);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,"on_tick");
    lua_pushcfunction(L,register_key);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,"on_key");
    lua_pushcfunction(L,register_mouse);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,"on_mouse");
    lua_pushcfunction(L,register_after);lua_setfield(L,-2,"after");
    lua_pushcfunction(L,register_every);lua_setfield(L,-2,"every");
    lua_pushcfunction(L,register_world_join);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,"on_world_join");
    lua_pushcfunction(L,register_world_leave);lua_pushcclosure(L,protected_game_call,1);lua_setfield(L,-2,"on_world_leave");
    lua_setglobal(L,"catfood");
    lua_newtable(L);
    lua_pushcfunction(L,spawn_task);lua_setfield(L,-2,"spawn");
    lua_pushcfunction(L,delay_task);lua_setfield(L,-2,"delay");
    lua_pushcfunction(L,wait_task);lua_setfield(L,-2,"wait");
    lua_pushcfunction(L,cancel_task);lua_setfield(L,-2,"cancel");
    lua_setglobal(L,"task");
    initialize_network(L);
    initialize_storage(L);
    initialize_drawing(L);
    initialize_font(L);
    initialize_packets(L);
    initialize_resources(L);
    initialize_data(L);
    initialize_compression(L);
    initialize_input(L);
    initialize_world_data(L);
    initialize_status(L);
    if(luaL_loadbufferx(L,(const char*)catfood_bootstrap,sizeof(catfood_bootstrap),"Catfood API","t"))return lua_error(L);
    lua_call(L,0,0);
    if(luaL_loadbufferx(L,(const char*)catfood_network_lua,sizeof(catfood_network_lua),"Catfood network API","t"))return lua_error(L);
    lua_call(L,0,0);
    if(luaL_loadbufferx(L,(const char*)catfood_workspace_lua,sizeof(catfood_workspace_lua),"Catfood workspace API","t"))return lua_error(L);
    lua_call(L,0,0);
    if(luaL_loadbufferx(L,(const char*)catfood_packets_lua,sizeof(catfood_packets_lua),"Catfood packet API","t"))return lua_error(L);
    lua_call(L,0,0);
    if(luaL_loadbufferx(L,(const char*)catfood_resources_lua,sizeof(catfood_resources_lua),"Catfood resource API","t"))return lua_error(L);
    lua_call(L,0,0);
    if(luaL_loadbufferx(L,(const char*)catfood_input_lua,sizeof(catfood_input_lua),"Catfood input API","t"))return lua_error(L);
    lua_call(L,0,0);
    if(luaL_loadbufferx(L,(const char*)catfood_compression_lua,sizeof(catfood_compression_lua),"Catfood compression API","t"))return lua_error(L);
    lua_call(L,0,0);
    if(luaL_loadbufferx(L,(const char*)catfood_world_data_lua,sizeof(catfood_world_data_lua),"Catfood scoreboard and chat API","t"))return lua_error(L);
    lua_call(L,0,0);
    if(luaL_loadbufferx(L,(const char*)catfood_events_lua,sizeof(catfood_events_lua),"Catfood player event API","t"))return lua_error(L);
    lua_call(L,0,0);
    ctx->started=GetTickCount64();lua_sethook(L,execution_hook,LUA_MASKCOUNT,1000);
    lua_pushcfunction(L,traceback);
    int handler=lua_gettop(L);
    lua_pushcfunction(L,execute_chunk);
    if(lua_pcall(L,0,0,handler))return lua_error(L);
    return 0;
}
static void run_script(const char* source,size_t length,char* response,size_t* response_length,int* success,JNIEnv* env) {
    run_context* ctx=(run_context*)calloc(1,sizeof(*ctx));
    if(!ctx){strcpy_s(response,OUTPUT_LIMIT,"out of memory");*response_length=strlen(response);*success=0;return;}
    ctx->source=source;ctx->source_length=length;ctx->env=env;
    int local_frame=env&&(*env)->PushLocalFrame(env,64)==JNI_OK;
    if(env&&!local_frame){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);ctx->env=NULL;}
    if(local_frame)ctx->minecraft=find_game_class(env);
    lua_State* L=lua_newstate(limited_alloc,ctx);
    if(!L){strcpy_s(response,OUTPUT_LIMIT,"could not create Lua state");*response_length=strlen(response);*success=0;goto done;}
    int result=lua_cpcall(L,initialize_and_run,ctx);
    if(result){
        const char* error=lua_tostring(L,-1);
        if(error)append(ctx,error,strlen(error));
        *success=0;
    }else *success=1;
    if(ctx->output_truncated){
        const char marker[]="\n[Catfood: output truncated at 64 KiB]\n";
        size_t marker_length=sizeof(marker)-1;
        memcpy(ctx->output+OUTPUT_LIMIT-1-marker_length,marker,marker_length);
        ctx->output_length=OUTPUT_LIMIT-1;
    }
    *response_length=ctx->output_length;
    memcpy(response,ctx->output,*response_length);
    status_close_context(ctx);chat_close_context(ctx);input_close_context(ctx);sound_close_context(ctx);packet_close_context(ctx);net_abort(ctx->network);lua_close(L);net_release(ctx->network);ctx->network=NULL;
done:
    mob_overlay_destroy(ctx->overlay);
    if(local_frame){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);(*env)->PopLocalFrame(env,NULL);}
    free(ctx);
}
static int read_exact(HANDLE pipe,void* data,DWORD length) {
    BYTE* p=(BYTE*)data;
    while(length){DWORD got=0;if(!ReadFile(pipe,p,length,&got,NULL)||!got)return 0;p+=got;length-=got;}
    return 1;
}
static int write_exact(HANDLE pipe,const void* data,DWORD length) {
    const BYTE* p=(const BYTE*)data;
    while(length){DWORD sent=0;if(!WriteFile(pipe,p,length,&sent,NULL)||!sent)return 0;p+=sent;length-=sent;}
    return 1;
}
static DWORD WINAPI server_thread(void* unused) {
    (void)unused;
    HMODULE image=(HMODULE)(uintptr_t)catfood_image_base;
    void* tls=catfood_tls_attach(image);
    if(!tls)return 1;
    HMODULE jvm=GetModuleHandleW(L"jvm.dll");
    get_vms_fn get_vms=jvm?(get_vms_fn)GetProcAddress(jvm,"JNI_GetCreatedJavaVMs"):NULL;
    JavaVM* vm=NULL;jsize count=0;JNIEnv* env=NULL;
    if(get_vms&&get_vms(&vm,1,&count)==JNI_OK&&count) (*vm)->AttachCurrentThreadAsDaemon(vm,(void**)&env,NULL);
    wchar_t name[100];swprintf_s(name,100,L"\\\\.\\pipe\\catfood-%lu",GetCurrentProcessId());
    managed_server(env,name);
    if(env)(*vm)->DetachCurrentThread(vm);
    catfood_tls_detach(image,tls);
    return 0;
}
BOOL WINAPI DllMain(HINSTANCE instance,DWORD reason,LPVOID reserved) {
    (void)reserved;
    if(reason==DLL_PROCESS_ATTACH){
        HMODULE image=(HMODULE)(uintptr_t)catfood_image_base;
        if(!image || !catfood_register_unwind(image))return FALSE;
        DisableThreadLibraryCalls(instance);
        HANDLE thread=CreateThread(NULL,0,server_thread,NULL,0,NULL);
        if(!thread)return FALSE;
        CloseHandle(thread);
    }
    return TRUE;
}
