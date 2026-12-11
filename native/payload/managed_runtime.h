/* The scheduler owns Lua; the control thread only changes cancellation flags. */
#define SCRIPT_LIMIT 8
#define WORLD_JOIN (-3)
#define WORLD_LEAVE (-4)
typedef struct managed_script { uint32_t id;volatile LONG stop;lua_State* L;run_context* ctx;unsigned char state; } managed_script;
static managed_script scripts[SCRIPT_LIMIT];
static SRWLOCK scripts_lock=SRWLOCK_INIT;
static uint32_t cancelled_ids[64];
static ULONGLONG cancelled_at[64],last_contact;
static unsigned cancelled_cursor,poll_cursor,pump_cursor;
static volatile LONG control_ready;
static volatile LONG shutdown_requested;
static DWORD worker_id;
static int initialize_and_run(lua_State* L);
static void run_script(const char*,size_t,char*,size_t*,int*,JNIEnv*);

static int callback_count(run_context* ctx) {
    int count=0;for(int i=0;i<CALLBACK_LIMIT;i++)if(ctx->callbacks[i].ref!=LUA_NOREF)count++;
    for(int i=0;i<TASK_LIMIT;i++)if(ctx->tasks[i].ref!=LUA_NOREF)count++;
    return count;
}
static int free_task(run_context* ctx) {
    for(int i=0;i<TASK_LIMIT;i++)if(ctx->tasks[i].ref==LUA_NOREF)return i;
    return -1;
}
static void mark_task(lua_State* L) {
    int thread=lua_gettop(L);
    lua_pushlightuserdata(L,&task_registry_key);lua_rawget(L,LUA_REGISTRYINDEX);
    lua_pushvalue(L,thread);lua_pushboolean(L,1);lua_rawset(L,-3);lua_pop(L,1);
}
static void release_task(lua_State* L,script_task* task) {
    net_cancel_task(context(L)->network,task->token);
    packet_cancel_task(context(L),task->token);
    luaL_unref(L,LUA_REGISTRYINDEX,task->ref);task->ref=LUA_NOREF;task->thread=NULL;
}
static int cancel_task(lua_State* L) {
    run_context* ctx=context(L);
    if(!ctx->managed)return luaL_error(L,"task.cancel requires managed Execute with runtime API 9");
    luaL_checktype(L,1,LUA_TTHREAD);
    if(!owned_task(L,1))return luaL_error(L,"task.cancel requires a task owned by this script");
    lua_State* thread=lua_tothread(L,1);
    for(int i=0;i<TASK_LIMIT;i++)if(ctx->tasks[i].ref!=LUA_NOREF&&ctx->tasks[i].thread==thread){
        if(i==ctx->active_task){
            if(thread!=L||!lua_isyieldable(L))return luaL_error(L,"cannot cancel a running task across a non-yieldable or nested call");
            ctx->tasks[i].cancelled=1;return lua_yield(L,0);
        }
        release_task(L,&ctx->tasks[i]);lua_pushboolean(L,1);return 1;
    }
    lua_pushboolean(L,0);return 1;
}
static int queue_task(lua_State* L,int function,ULONGLONG delay) {
    run_context* ctx=context(L);
    if(!ctx->managed)return luaL_error(L,"task scheduling requires managed Execute");
    luaL_checktype(L,function,LUA_TFUNCTION);
    int index=free_task(ctx),last=lua_gettop(L),count=last-function+1;
    if(index<0)return luaL_error(L,"a script can own at most 32 tasks including its main task");
    luaL_checkstack(L,count+1,"too many task arguments");
    lua_State* thread=lua_newthread(L);mark_task(L);luaL_checkstack(thread,count,"too many task arguments");
    for(int i=function;i<=last;i++)lua_pushvalue(L,i);
    lua_xmove(L,thread,count);
    int ref=luaL_ref(L,LUA_REGISTRYINDEX);
    unsigned profile_index=profile_location(L,function,1);
    script_task* task=&ctx->tasks[index];task->profile_index=profile_index;task->thread=thread;task->ref=ref;task->arguments=count-1;task->waiting=0;task->cancelled=0;task->due=GetTickCount64()+delay;task->token=++ctx->task_serial;
    lua_rawgeti(L,LUA_REGISTRYINDEX,ref);return 1;
}
static int spawn_task(lua_State* L) { return queue_task(L,1,0); }
static int delay_task(lua_State* L) {
    lua_Number seconds=luaL_checknumber(L,1);
    if(!(seconds>=0&&seconds<=86400))return luaL_error(L,"task.delay delay must be 0 to 86400 seconds");
    lua_Number value=seconds*1000;ULONGLONG delay=(ULONGLONG)value;if((lua_Number)delay<value)delay++;
    return queue_task(L,2,delay);
}
static int wait_task(lua_State* L) {
    run_context* ctx=context(L);
    if(!ctx->managed||ctx->active_task<0||ctx->tasks[ctx->active_task].thread!=L)return luaL_error(L,"task.wait requires the main task or a task.spawn function; callbacks must use task.spawn");
    lua_Number seconds=luaL_optnumber(L,1,0);
    if(!(seconds>=0&&seconds<=86400))return luaL_error(L,"task.wait delay must be 0 to 86400 seconds");
    if(!lua_isyieldable(L))return luaL_error(L,"task.wait cannot cross a non-yieldable C call");
    if(stopped(ctx))return luaL_error(L,"script unloaded");
    lua_Number value=seconds*1000;ULONGLONG delay=(ULONGLONG)value;if((lua_Number)delay<value)delay++;
    script_task* task=&ctx->tasks[ctx->active_task];task->waiting=1;task->wait_started=GetTickCount64();task->due=task->wait_started+delay;
    return lua_yield(L,0);
}
static int resume_task(lua_State* L,run_context* ctx) {
    script_task* task=&ctx->tasks[ctx->active_task];lua_State* thread=task->thread;
    int arguments=task->arguments;task->arguments=0;
    if(task->waiting){lua_settop(thread,0);lua_pushnumber(thread,(lua_Number)(GetTickCount64()-task->wait_started)/1000);arguments=1;task->waiting=0;}
    double began=profile_clock();int result=lua_resume(thread,arguments);
    profile_sample(ctx,task->profile_index,began,result!=0&&result!=LUA_YIELD);
    if(task->cancelled){release_task(L,task);return 0;}
    if(result==LUA_YIELD){if(!task->waiting)return luaL_error(L,"scheduled tasks must yield using task.wait");}
    else if(result){
        const char* message=lua_tostring(thread,-1);luaL_traceback(L,thread,message?message:"task raised a non-string error",0);return lua_error(L);
    }else release_task(L,task);
    return 0;
}
static int invoke_task(lua_State* L) {
    run_context* ctx=(run_context*)lua_touserdata(L,1);lua_settop(L,0);return resume_task(L,ctx);
}
static int start_main_task(lua_State* L) {
    run_context* ctx=context(L);int index=free_task(ctx);
    if(index<0)return luaL_error(L,"main task slot unavailable");
    unsigned profile_index=profile_location(L,-1,0);
    lua_State* thread=lua_newthread(L);mark_task(L);int ref=luaL_ref(L,LUA_REGISTRYINDEX);lua_xmove(L,thread,1);
    script_task* task=&ctx->tasks[index];task->profile_index=profile_index;task->thread=thread;task->ref=ref;task->token=++ctx->task_serial;
    ctx->active_task=index;int result=resume_task(L,ctx);ctx->active_task=-1;return result;
}
static int disconnect_callback(lua_State* L) {
    run_context* ctx=context(L);unsigned token=(unsigned)lua_tointeger(L,lua_upvalueindex(1));
    for(int i=0;i<CALLBACK_LIMIT;i++)if(ctx->callbacks[i].token==token&&ctx->callbacks[i].ref!=LUA_NOREF){
        luaL_unref(L,LUA_REGISTRYINDEX,ctx->callbacks[i].ref);ctx->callbacks[i].ref=LUA_NOREF;
    }
    return 0;
}
static int register_callback(lua_State* L,int argument,int key,ULONGLONG delay) {
    run_context* ctx=context(L);
    if(!ctx->managed)return luaL_error(L,"persistent callbacks require Execute with runtime API 5");
    luaL_checktype(L,argument,LUA_TFUNCTION);
    for(int i=0;i<CALLBACK_LIMIT;i++)if(ctx->callbacks[i].ref==LUA_NOREF){
        script_callback* callback=&ctx->callbacks[i];
        callback->profile_index=profile_location(L,argument,key==WORLD_JOIN?7:key==WORLD_LEAVE?8:key==-1?2:key==-2?3:key==0?4:key<MOUSE_KEY_BASE?5:6);
        lua_pushvalue(L,argument);callback->ref=luaL_ref(L,LUA_REGISTRYINDEX);
        callback->key=key;callback->down=1;callback->token=++ctx->callback_serial;
        callback->due=GetTickCount64()+delay;callback->interval=key==-2?delay:0;
        lua_newtable(L);lua_pushinteger(L,callback->token);lua_pushcclosure(L,disconnect_callback,1);lua_setfield(L,-2,"disconnect");return 1;
    }
    return luaL_error(L,"a script can register at most 32 callbacks");
}
static int register_tick(lua_State* L) {
    if(!context(L)->env||!context(L)->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    return register_callback(L,1,0,0);
}
static int register_key(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!ctx->managed||!env||!ctx->minecraft)return luaL_error(L,"key callbacks require a managed Minecraft script");
    return register_callback(L,2,key_code(L,1),0);
}
static int register_mouse(lua_State* L) {
    run_context* ctx=context(L);JNIEnv* env=ctx->env;
    if(!ctx->managed||!env||!ctx->minecraft)return luaL_error(L,"mouse callbacks require a managed Minecraft script");
    int button=mouse_button(L);
    jclass type=load_game_class(ctx,"org.lwjgl.input.Mouse");
    jmethodID down=type?(*env)->GetStaticMethodID(env,type,"isButtonDown","(I)Z"):NULL;
    if(!down||(*env)->ExceptionCheck(env))return luaL_error(L,"could not resolve LWJGL mouse state");
    return register_callback(L,2,MOUSE_KEY_BASE+button,0);
}
static int register_timer(lua_State* L,int repeating) {
    lua_Number seconds=luaL_checknumber(L,1);
    if(!(seconds>=(repeating?0.01:0)&&seconds<=86400))return luaL_error(L,repeating?"timer interval must be 0.01 to 86400 seconds":"timer delay must be 0 to 86400 seconds");
    lua_Number value=seconds*1000;ULONGLONG delay=(ULONGLONG)value;if((lua_Number)delay<value)delay++;
    return register_callback(L,2,repeating?-2:-1,delay);
}
static int register_after(lua_State* L) { return register_timer(L,0); }
static int register_every(lua_State* L) { return register_timer(L,1); }
static int register_world(lua_State* L,int kind) {
    if(!context(L)->env||!context(L)->minecraft)return luaL_error(L,"Minecraft 1.8.9 is unavailable");
    return register_callback(L,1,kind,0);
}
static int register_world_join(lua_State* L) { return register_world(L,WORLD_JOIN); }
static int register_world_leave(lua_State* L) { return register_world(L,WORLD_LEAVE); }
#include "profile_protocol.h"
static void finish_script(managed_script* script,unsigned char state) {
    if(script->ctx)status_close_context(script->ctx);
    if(script->ctx)chat_close_context(script->ctx);
    if(script->ctx)input_close_context(script->ctx);
    if(script->ctx)sound_close_context(script->ctx);
    if(script->ctx)packet_close_context(script->ctx);
    if(script->ctx)net_abort(script->ctx->network);
    if(script->ctx){mob_overlay_destroy(script->ctx->overlay);script->ctx->overlay=NULL;}
    if(script->ctx){mob_overlay_destroy(script->ctx->drawing);script->ctx->drawing=NULL;}
    if(script->L){lua_close(script->L);script->L=NULL;}
    if(script->ctx){net_release(script->ctx->network);script->ctx->network=NULL;}
    if(script->ctx&&script->ctx->observed_world){(*script->ctx->env)->DeleteWeakGlobalRef(script->ctx->env,script->ctx->observed_world);script->ctx->observed_world=NULL;}
    if(script->ctx&&script->ctx->minecraft){(*script->ctx->env)->DeleteGlobalRef(script->ctx->env,script->ctx->minecraft);script->ctx->minecraft=NULL;}
    script->state=state;
    if(script->ctx)remember_profile(script);
}
static void release_script(managed_script* script) {
    free(script->ctx);script->ctx=NULL;
    AcquireSRWLockExclusive(&scripts_lock);script->id=0;ReleaseSRWLockExclusive(&scripts_lock);
}
static uint32_t request_stop(uint32_t id) {
    uint32_t count=0;AcquireSRWLockExclusive(&scripts_lock);
    if(id){unsigned index=cancelled_cursor++%64;cancelled_ids[index]=id;cancelled_at[index]=GetTickCount64();}
    for(int i=0;i<SCRIPT_LIMIT;i++)if(scripts[i].id&&(!id||scripts[i].id==id)){InterlockedExchange(&scripts[i].stop,1);count++;}
    ReleaseSRWLockExclusive(&scripts_lock);return count;
}
static void record_error(managed_script* script) {
    const char* error=lua_tostring(script->L,-1);
    if(error){append(script->ctx,error,strlen(error));append(script->ctx,"\n",1);}
}
static void mark_output(run_context* ctx) {
    if(ctx->output_length>OUTPUT_LIMIT-32){ctx->output_length=OUTPUT_LIMIT-32;ctx->output_truncated=1;}
    if(ctx->output_truncated){
        const char marker[]="\n[Catfood: output truncated]\n";
        size_t length=ctx->output_length,cut=length>sizeof(marker)?length-(sizeof(marker)-1):0;
        while(cut&&((unsigned char)ctx->output[cut]&0xC0)==0x80)cut--;
        memcpy(ctx->output+cut,marker,sizeof(marker)-1);ctx->output_length=cut+sizeof(marker)-1;ctx->output_truncated=0;
    }
}
static int sample_world_events(run_context* ctx,int* left,int* joined) {
    JNIEnv* env=ctx->env;
    int subscriptions=0;for(int i=0;i<CALLBACK_LIMIT;i++)if(ctx->callbacks[i].ref!=LUA_NOREF&&(ctx->callbacks[i].key==WORLD_JOIN||ctx->callbacks[i].key==WORLD_LEAVE))subscriptions=1;
    if(!subscriptions){if(ctx->observed_world)(*env)->DeleteWeakGlobalRef(env,ctx->observed_world);ctx->observed_world=NULL;ctx->had_world=0;return 1;}
    if(!env||!ctx->minecraft)return 0;
    int ok=0;if((*env)->PushLocalFrame(env,16)!=JNI_OK){if((*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);return 0;}
    jobject object=player(ctx),world=NULL;
    if(object){jclass type=(*env)->GetObjectClass(env,object);jfieldID field=player_world_field(env,type);if(!field)goto done;world=(*env)->GetObjectField(env,object,field);}
    if((*env)->ExceptionCheck(env))goto done;
    int different=world?(!ctx->had_world||!(*env)->IsSameObject(env,ctx->observed_world,world)):ctx->had_world;
    if(different){
        jweak next=world?(*env)->NewWeakGlobalRef(env,world):NULL;if(world&&!next)goto done;
        *left=ctx->had_world;*joined=world!=NULL;
        if(ctx->observed_world)(*env)->DeleteWeakGlobalRef(env,ctx->observed_world);
        ctx->observed_world=next;ctx->had_world=world!=NULL;
    }
    ok=1;
done:
    if((*env)->ExceptionCheck(env)){(*env)->ExceptionClear(env);ok=0;}
    (*env)->PopLocalFrame(env,NULL);return ok;
}
static int sample_events(run_context* ctx,int* tick,int* focused,unsigned char keys[INPUT_KEY_LIMIT]) {
    JNIEnv* env=ctx->env;if(!env||!ctx->minecraft)return 0;
    ctx->game_error[0]=0;
    int result=0;
    if((*env)->PushLocalFrame(env,32)!=JNI_OK)return -1;
    jobject object=player(ctx),game=minecraft_instance(ctx);
    if(!object||!game)goto done;
    jclass type=(*env)->GetObjectClass(env,object);
    jfieldID age=player_field(env,type,"W","ticksExisted","f_41909716","I");
    if(!age){result=-1;goto done;}
    *tick=(*env)->GetIntField(env,object,age);result=1;
    int has_keys=0;for(int i=0;i<CALLBACK_LIMIT;i++)if(ctx->callbacks[i].ref!=LUA_NOREF&&ctx->callbacks[i].key>0)has_keys=1;
    if(has_keys){
        int gameplay=0,opened=0;
        if(!read_client_input(ctx,&gameplay,&opened)){result=-1;goto done;}
        *focused=gameplay&&!opened;
        if(*focused){
            jclass keyboard=NULL,mouse=NULL;jmethodID key_down=NULL,button_down=NULL;
            for(int i=0;i<CALLBACK_LIMIT;i++)if(ctx->callbacks[i].ref!=LUA_NOREF&&ctx->callbacks[i].key>0){
                int key=ctx->callbacks[i].key;
                if(key<MOUSE_KEY_BASE){
                    if(!keyboard){keyboard=load_game_class(ctx,"org.lwjgl.input.Keyboard");key_down=keyboard?(*env)->GetStaticMethodID(env,keyboard,"isKeyDown","(I)Z"):NULL;}
                    if(!key_down){result=-1;goto done;}
                    keys[key]=(unsigned char)(*env)->CallStaticBooleanMethod(env,keyboard,key_down,key);
                }else{
                    if(!mouse){mouse=load_game_class(ctx,"org.lwjgl.input.Mouse");button_down=mouse?(*env)->GetStaticMethodID(env,mouse,"isButtonDown","(I)Z"):NULL;}
                    if(!button_down){result=-1;goto done;}
                    keys[key]=(unsigned char)(*env)->CallStaticBooleanMethod(env,mouse,button_down,key-MOUSE_KEY_BASE);
                }
                if((*env)->ExceptionCheck(env)){result=-1;break;}
            }
        }
    }
done:
    if((*env)->ExceptionCheck(env)){capture_java_exception(ctx);result=-1;}
    (*env)->PopLocalFrame(env,NULL);return result;
}
static int invoke_callback(lua_State* L) {
    run_context* ctx=(run_context*)lua_touserdata(L,1);
    lua_settop(L,0);lua_pushcfunction(L,traceback);
    lua_rawgeti(L,LUA_REGISTRYINDEX,ctx->active_ref);
    int arguments=0;if(ctx->active_tick){lua_pushinteger(L,ctx->last_tick);arguments=1;}
    if(lua_pcall(L,arguments,0,1))return lua_error(L);
    return 0;
}
static void pump_scripts(void) {
    ULONGLONG started=GetTickCount64();
    if(started-last_contact>10000)request_stop(0);
    for(int step=0;step<SCRIPT_LIMIT;step++){
        managed_script* script=&scripts[pump_cursor++%SCRIPT_LIMIT];
        if(!script->id||!script->L)continue;
        run_context* ctx=script->ctx;
        if(stopped(ctx)){finish_script(script,2);continue;}
        if(!callback_count(ctx)){finish_script(script,0);continue;}
        int tick=0,focused=0;unsigned char keys[INPUT_KEY_LIMIT]={0};
        int left=0,joined=0;
        if(!sample_world_events(ctx,&left,&joined)){const char message[]="could not read Minecraft world state\n";append(ctx,message,sizeof(message)-1);finish_script(script,3);continue;}
        int has_game_callbacks=0;for(int i=0;i<CALLBACK_LIMIT;i++)if(ctx->callbacks[i].ref!=LUA_NOREF&&ctx->callbacks[i].key>=0)has_game_callbacks=1;
        int present=has_game_callbacks?sample_events(ctx,&tick,&focused,keys):0;
        if(present<0){const char message[]="could not read Minecraft tick/input state";append(ctx,message,sizeof(message)-1);if(ctx->game_error[0]){append(ctx,": ",2);append(ctx,ctx->game_error,strlen(ctx->game_error));}append(ctx,"\n",1);finish_script(script,3);continue;}
        int changed=present&&(!ctx->tick_seen||tick!=ctx->last_tick);ctx->tick_seen=present;ctx->last_tick=tick;
        if(!present)ctx->keys_armed=0;
        unsigned last_token=ctx->callback_serial;
        for(int phase=0;phase<2&&script->L;phase++)for(int i=0;i<CALLBACK_LIMIT&&script->L;i++){
            script_callback* callback=&ctx->callbacks[i];
            if(callback->ref==LUA_NOREF||callback->token>last_token)continue;
            if((callback->key==WORLD_LEAVE)!=(phase==0))continue;
            int trigger=callback->key==WORLD_LEAVE?left:callback->key==WORLD_JOIN?(joined||(callback->down&&ctx->had_world)):callback->key<0?GetTickCount64()>=callback->due:callback->key>0?(focused&&ctx->keys_armed&&keys[callback->key]&&!callback->down):changed;
            if(callback->key==WORLD_JOIN&&ctx->had_world)callback->down=0;
            if(callback->key>0)callback->down=keys[callback->key];
            if(!trigger)continue;
            if(stopped(ctx)){finish_script(script,2);break;}
            ctx->started=GetTickCount64();ctx->ticks=0;ctx->exhausted=0;
            ctx->active_ref=callback->ref;ctx->active_tick=!callback->key;
            int once=callback->key==-1;unsigned token=callback->token;
            if(once)callback->ref=LUA_NOREF;
            unsigned profile_index=callback->profile_index;double began=profile_clock();
            int result=lua_cpcall(script->L,invoke_callback,ctx);profile_sample(ctx,profile_index,began,result!=0);
            if(result){if(!stopped(ctx))record_error(script);finish_script(script,stopped(ctx)?2:3);break;}
            if(once)luaL_unref(script->L,LUA_REGISTRYINDEX,ctx->active_ref);
            else if(callback->token==token&&callback->ref!=LUA_NOREF&&callback->key==-2)callback->due=GetTickCount64()+callback->interval;
            if(GetTickCount64()-ctx->started>=1000){const char message[]="script execution limit reached\n";append(ctx,message,sizeof(message)-1);finish_script(script,stopped(ctx)?2:3);break;}
            lua_settop(script->L,0);
        }
        unsigned last_task=ctx->task_serial;
        for(int step=0;step<TASK_LIMIT&&script->L;step++){
            int index=(int)(ctx->task_cursor++%TASK_LIMIT);script_task* task=&ctx->tasks[index];
            if(task->ref==LUA_NOREF||task->token>last_task||GetTickCount64()<task->due)continue;
            if(stopped(ctx)){finish_script(script,2);break;}
            ctx->started=GetTickCount64();ctx->ticks=0;ctx->exhausted=0;ctx->active_task=index;
            int result=lua_cpcall(script->L,invoke_task,ctx);ctx->active_task=-1;
            if(result){if(!stopped(ctx))record_error(script);finish_script(script,stopped(ctx)?2:3);break;}
            if(GetTickCount64()-ctx->started>=1000){const char message[]="script execution limit reached\n";append(ctx,message,sizeof(message)-1);finish_script(script,stopped(ctx)?2:3);break;}
            lua_settop(script->L,0);
            if(GetTickCount64()-started>=50)break;
        }
        ctx->keys_armed=focused;
        if(script->L&&!callback_count(ctx))finish_script(script,0);
        if(GetTickCount64()-started>=50)break;
    }
}
static size_t start_managed(uint32_t id,const char* source,size_t length,const wchar_t* root,const char* document,unsigned memory_mb,JNIEnv* env,unsigned char* response,int* success) {
    managed_script* script=NULL;
    for(int i=0;i<20&&!control_ready;i++)Sleep(5);
    AcquireSRWLockExclusive(&scripts_lock);
    int duplicate=0;for(int i=0;i<SCRIPT_LIMIT;i++)if(scripts[i].id==id)duplicate=1;
    if(id&&!duplicate&&control_ready)for(int i=0;i<SCRIPT_LIMIT;i++)if(!scripts[i].id){script=&scripts[i];script->id=id;script->state=1;InterlockedExchange(&script->stop,0);break;}
    if(script)for(int i=0;i<64;i++)if(cancelled_ids[i]==id&&GetTickCount64()-cancelled_at[i]<10000)InterlockedExchange(&script->stop,1);
    ReleaseSRWLockExclusive(&scripts_lock);
    memcpy(response,&id,4);response[4]=3;*success=0;
    if(!script){const char* message="Cannot start script: Stop channel unavailable, duplicate ID, or eight script slots are occupied";memcpy(response+5,message,strlen(message));return 5+strlen(message);}
    script->ctx=(run_context*)calloc(1,sizeof(run_context));
    if(!script->ctx){const char* message="out of memory";release_script(script);memcpy(response+5,message,strlen(message));return 5+strlen(message);}
    run_context* ctx=script->ctx;ctx->memory_limit=(size_t)memory_mb*1024u*1024u;ctx->managed=1;ctx->env=env;ctx->stop_flag=&script->stop;ctx->source=source;ctx->source_length=length;
    if(root)wcscpy_s(ctx->storage_root,1025,root);
    if(document)strcpy_s(ctx->document_id,101,document);
    for(int i=0;i<CALLBACK_LIMIT;i++)ctx->callbacks[i].ref=LUA_NOREF;
    for(int i=0;i<TASK_LIMIT;i++)ctx->tasks[i].ref=LUA_NOREF;
    ctx->active_task=-1;
    if(env&&(*env)->PushLocalFrame(env,64)==JNI_OK){jclass type=find_game_class(env);if(type)ctx->minecraft=(*env)->NewGlobalRef(env,type);(*env)->PopLocalFrame(env,NULL);}
    if(env&&(*env)->ExceptionCheck(env))(*env)->ExceptionClear(env);
    script->L=lua_newstate(limited_alloc,ctx);
    int result=script->L?lua_cpcall(script->L,initialize_and_run,ctx):LUA_ERRMEM;
    ctx->source=NULL;ctx->source_length=0;
    if(result){if(script->L){if(!stopped(ctx))record_error(script);}else{const char message[]="could not create Lua state";append(ctx,message,sizeof(message)-1);}finish_script(script,stopped(ctx)?2:3);}
    else if(stopped(ctx))finish_script(script,2);
    else if(GetTickCount64()-ctx->started>=1000){const char message[]="script execution limit reached\n";append(ctx,message,sizeof(message)-1);finish_script(script,3);}
    else if(!callback_count(ctx))finish_script(script,0);
    else lua_settop(script->L,0);
    mark_output(ctx);response[4]=script->state;memcpy(response+5,ctx->output,ctx->output_length);
    size_t size=5+ctx->output_length;ctx->output_length=0;ctx->output_truncated=0;*success=script->state!=3;
    if(!script->L)release_script(script);
    return size;
}
static size_t poll_managed(unsigned char* response) {
    uint32_t count=0;size_t size=4;
    for(int i=0;i<SCRIPT_LIMIT;i++){
        managed_script* script=&scripts[poll_cursor++%SCRIPT_LIMIT];if(!script->id)continue;
        mark_output(script->ctx);size_t length=script->ctx->output_length;
        if(size+9+length>OUTPUT_LIMIT)continue;
        memcpy(response+size,&script->id,4);response[size+4]=script->state;uint32_t bytes=(uint32_t)length;memcpy(response+size+5,&bytes,4);memcpy(response+size+9,script->ctx->output,length);size+=9+length;count++;
        script->ctx->output_length=0;script->ctx->output_truncated=0;
        if(!script->L)release_script(script);
    }
    poll_cursor++;memcpy(response,&count,4);return size;
}
static int pipe_io(HANDLE pipe,void* data,DWORD length,int writing) {
    BYTE* bytes=(BYTE*)data;ULONGLONG deadline=GetTickCount64()+2000;
    while(length){
        OVERLAPPED operation={0};operation.hEvent=CreateEventW(NULL,TRUE,FALSE,NULL);if(!operation.hEvent)return 0;
        DWORD amount=0;BOOL immediate=writing?WriteFile(pipe,bytes,length,&amount,&operation):ReadFile(pipe,bytes,length,&amount,&operation);
        int ok=immediate!=0;
        if(!immediate&&GetLastError()==ERROR_IO_PENDING){ULONGLONG now=GetTickCount64();DWORD remaining=now<deadline?(DWORD)(deadline-now):0;DWORD wait=WaitForSingleObject(operation.hEvent,remaining);if(wait==WAIT_OBJECT_0)ok=GetOverlappedResult(pipe,&operation,&amount,FALSE)!=0;else{CancelIoEx(pipe,&operation);GetOverlappedResult(pipe,&operation,&amount,TRUE);}}
        CloseHandle(operation.hEvent);if(!ok||!amount)return 0;bytes+=amount;length-=amount;
    }
    return 1;
}
static void respond_pipe(HANDLE pipe,int success,unsigned char* response,size_t length) {
    unsigned char status=(unsigned char)success;uint32_t size=(uint32_t)length;
    if(pipe_io(pipe,&status,1,1)&&pipe_io(pipe,&size,4,1)&&pipe_io(pipe,response,size,1)){
        /* A reader closes after consuming its reply; never block on FlushFileBuffers. */
        OVERLAPPED operation={0};operation.hEvent=CreateEventW(NULL,TRUE,FALSE,NULL);unsigned char byte;DWORD amount;
        if(operation.hEvent){if(!ReadFile(pipe,&byte,1,&amount,&operation)&&GetLastError()==ERROR_IO_PENDING){if(WaitForSingleObject(operation.hEvent,250)!=WAIT_OBJECT_0)CancelIoEx(pipe,&operation);GetOverlappedResult(pipe,&operation,&amount,TRUE);}CloseHandle(operation.hEvent);}
    }
}
static int connect_pipe(HANDLE pipe,int scheduler) {
    OVERLAPPED operation={0};operation.hEvent=CreateEventW(NULL,TRUE,FALSE,NULL);if(!operation.hEvent)return 0;
    BOOL connected=ConnectNamedPipe(pipe,&operation);DWORD error=connected?0:GetLastError();
    if(!connected&&error==ERROR_IO_PENDING){for(;;){DWORD wait=WaitForSingleObject(operation.hEvent,10);if(wait==WAIT_OBJECT_0){DWORD ignored;connected=GetOverlappedResult(pipe,&operation,&ignored,FALSE);break;}if(wait!=WAIT_TIMEOUT||InterlockedCompareExchange(&shutdown_requested,0,0))break;if(scheduler)pump_scripts();}}
    else if(error==ERROR_PIPE_CONNECTED)connected=TRUE;
    if(!connected){CancelIoEx(pipe,&operation);DWORD ignored;GetOverlappedResult(pipe,&operation,&ignored,TRUE);}
    CloseHandle(operation.hEvent);return connected!=0;
}
static DWORD WINAPI control_server(void* unused) {
    (void)unused;HMODULE image=(HMODULE)(uintptr_t)catfood_image_base;void* tls=catfood_tls_attach(image);if(!tls)return 0;
    wchar_t name[100];swprintf_s(name,100,L"\\\\.\\pipe\\catfood-control-%lu",GetCurrentProcessId());
    while(!InterlockedCompareExchange(&shutdown_requested,0,0)){
        HANDLE pipe=CreateNamedPipeW(name,PIPE_ACCESS_DUPLEX|FILE_FLAG_OVERLAPPED,PIPE_TYPE_BYTE|PIPE_READMODE_BYTE|PIPE_WAIT|PIPE_REJECT_REMOTE_CLIENTS,1,4096,4096,0,NULL);
        if(pipe==INVALID_HANDLE_VALUE)break;InterlockedExchange(&control_ready,1);
        unsigned char key[32],command[8];uint32_t length=0;
        if(connect_pipe(pipe,0)&&pipe_io(pipe,key,32,0)&&!memcmp(key,catfood_session_key,32)&&pipe_io(pipe,&length,4,0)&&(length==4||length==8)&&pipe_io(pipe,command,length,0)){
            if(length==4){uint32_t id;memcpy(&id,command,4);uint32_t count=request_stop(id);respond_pipe(pipe,1,(unsigned char*)&count,4);}
            else if(!memcmp(command,"\0CF8",4)&&command[4]==1&&command[5]==0&&command[6]==0&&command[7]==0){
                uint32_t threads[2]={worker_id,GetCurrentThreadId()};request_stop(0);InterlockedExchange(&shutdown_requested,1);respond_pipe(pipe,1,(unsigned char*)threads,sizeof(threads));
            }
        }
        DisconnectNamedPipe(pipe);CloseHandle(pipe);
    }
    InterlockedExchange(&control_ready,0);catfood_tls_detach(image,tls);return 0;
}
static void managed_server(JNIEnv* env,const wchar_t* name) {
    worker_id=GetCurrentThreadId();last_contact=GetTickCount64();HANDLE control=CreateThread(NULL,0,control_server,NULL,0,NULL);
    while(!InterlockedCompareExchange(&shutdown_requested,0,0)){
        HANDLE pipe=CreateNamedPipeW(name,PIPE_ACCESS_DUPLEX|FILE_FLAG_OVERLAPPED,PIPE_TYPE_BYTE|PIPE_READMODE_BYTE|PIPE_WAIT|PIPE_REJECT_REMOTE_CLIENTS,1,65536,65536,0,NULL);
        if(pipe==INVALID_HANDLE_VALUE)break;
        unsigned char key[32];uint32_t length=0;
        if(connect_pipe(pipe,1)&&pipe_io(pipe,key,32,0)&&!memcmp(key,catfood_session_key,32)&&pipe_io(pipe,&length,4,0)&&length<=SOURCE_LIMIT+1140){
            unsigned char* source=(unsigned char*)malloc((size_t)length+1);unsigned char* response=(unsigned char*)malloc(OUTPUT_LIMIT);
            if(source&&response&&pipe_io(pipe,source,length,0)&&!InterlockedCompareExchange(&shutdown_requested,0,0)){
                source[length]=0;last_contact=GetTickCount64();int success=1;size_t size=0;
                pump_scripts();
                if(length>=5&&!memcmp(source,"\0CF5",4)){
                    if(source[4]==1&&length>=9&&length-9<=SOURCE_LIMIT){uint32_t id;memcpy(&id,source+5,4);size=start_managed(id,(const char*)source+9,length-9,NULL,NULL,8,env,response,&success);}
                    else if((source[4]==3&&length>=12)||(source[4]==5&&length>=16)){
                        unsigned shift=source[4]==5?4:0,memory_mb=8;if(shift)memcpy(&memory_mb,source+9,4);
                        uint32_t id;memcpy(&id,source+5,4);unsigned names=source[9+shift],bytes=source[10+shift]|((unsigned)source[11+shift]<<8),offset=12+shift+names+bytes;
                        wchar_t root[1025]={0};char document[101]={0};int valid=(memory_mb==4||memory_mb==8||memory_mb==16||memory_mb==32||memory_mb==64)&&names>=1&&names<=100&&bytes>=1&&bytes<=1024&&offset<=length&&length-offset<=SOURCE_LIMIT;
                        if(valid){for(unsigned i=0;i<names;i++){unsigned char c=source[12+shift+i];if(!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='_'||c=='-'))valid=0;document[i]=(char)c;}}
                        if(valid){int count=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,(char*)source+12+shift+names,bytes,root,1024);if(!count||memchr(source+12+shift+names,0,bytes))valid=0;else root[count]=0;}
                        if(valid)size=start_managed(id,(const char*)source+offset,length-offset,root,document,memory_mb,env,response,&success);
                        else{success=0;memcpy(response,"invalid storage identity",24);size=24;}
                    }
                    else if(source[4]==4&&length==5)size=write_profiles(response);
                    else if(source[4]==2&&length==5)size=poll_managed(response);
                    else{const char* message="invalid managed command";success=0;size=strlen(message);memcpy(response,message,size);}
                }else if(length<=SOURCE_LIMIT)run_script((const char*)source,length,(char*)response,&size,&success,env);
                else{success=0;memcpy(response,"source too large",16);size=16;}
                respond_pipe(pipe,success,response,size);
            }
            free(source);free(response);
        }
        DisconnectNamedPipe(pipe);CloseHandle(pipe);
    }
    InterlockedExchange(&shutdown_requested,1);request_stop(0);
    for(int i=0;i<SCRIPT_LIMIT;i++)if(scripts[i].id){finish_script(&scripts[i],2);release_script(&scripts[i]);}
    if(control){WaitForSingleObject(control,INFINITE);CloseHandle(control);}
}
