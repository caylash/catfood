typedef struct profile_snapshot {uint32_t id,memory,limit;unsigned char tasks,listeners;script_profile profile;} profile_snapshot;
static profile_snapshot completed_profiles[8];
static unsigned completed_profile_cursor;
static profile_snapshot snapshot_profile(managed_script* script){
    run_context* ctx=script->ctx;profile_snapshot snapshot={0};snapshot.id=script->id;snapshot.memory=(uint32_t)ctx->allocated;snapshot.limit=(uint32_t)(ctx->memory_limit?ctx->memory_limit:MEMORY_LIMIT);snapshot.profile=ctx->profile;
    if(script->L){for(int i=0;i<TASK_LIMIT;i++)if(ctx->tasks[i].ref!=LUA_NOREF)snapshot.tasks++;for(int i=0;i<CALLBACK_LIMIT;i++)if(ctx->callbacks[i].ref!=LUA_NOREF)snapshot.listeners++;}return snapshot;
}
static void remember_profile(managed_script* script){
    for(int i=0;i<8;i++)if(completed_profiles[i].id==script->id)completed_profiles[i].id=0;
    completed_profiles[completed_profile_cursor++%8]=snapshot_profile(script);
}
static void profile_u32(unsigned char** cursor,uint32_t value){memcpy(*cursor,&value,4);*cursor+=4;}
static void profile_double(unsigned char** cursor,double value){memcpy(*cursor,&value,8);*cursor+=8;}
static void write_profile(unsigned char** cursor,const profile_snapshot* snapshot){
    const script_profile* profile=&snapshot->profile;profile_u32(cursor,snapshot->id);profile_u32(cursor,snapshot->memory);profile_u32(cursor,(uint32_t)profile->peak);profile_u32(cursor,snapshot->limit);profile_u32(cursor,profile->calls);profile_u32(cursor,profile->denials);
    profile_double(cursor,profile->total_ms);profile_double(cursor,profile->max_ms);*(*cursor)++=snapshot->tasks;*(*cursor)++=snapshot->listeners;
    unsigned count=profile->sites+(profile->site[PROFILE_SITES].calls?1:0);*(*cursor)++=(unsigned char)count;
    for(unsigned i=0;i<count;i++){
        const profile_site* site=&profile->site[i];size_t length=strlen(site->source);*(*cursor)++=site->kind;
        profile_u32(cursor,site->line);profile_u32(cursor,site->calls);profile_u32(cursor,site->errors);profile_double(cursor,site->total_ms);profile_double(cursor,site->max_ms);*(*cursor)++=(unsigned char)length;memcpy(*cursor,site->source,length);*cursor+=length;
    }
}
static size_t write_profiles(unsigned char* response){
    uint32_t count=0;unsigned char* cursor=response+4;
    for(int i=0;i<SCRIPT_LIMIT;i++)if(scripts[i].id&&scripts[i].ctx){profile_snapshot snapshot=snapshot_profile(&scripts[i]);write_profile(&cursor,&snapshot);count++;}
    for(int i=0;i<8;i++)if(completed_profiles[i].id){int duplicate=0;for(int k=0;k<SCRIPT_LIMIT;k++)if(scripts[k].id==completed_profiles[i].id)duplicate=1;if(!duplicate){write_profile(&cursor,&completed_profiles[i]);count++;}}
    memcpy(response,&count,4);return (size_t)(cursor-response);
}
