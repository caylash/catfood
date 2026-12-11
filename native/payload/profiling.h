static double profile_clock(void){LARGE_INTEGER now,frequency;QueryPerformanceCounter(&now);QueryPerformanceFrequency(&frequency);return (double)now.QuadPart*1000.0/(double)frequency.QuadPart;}
static unsigned profile_location(lua_State* L,int function,unsigned char kind){
    run_context* ctx=context(L);lua_Debug info={0};lua_pushvalue(L,function);int known=lua_getinfo(L,">S",&info);
    char source[PROFILE_SOURCE+1]={0};const char* name=known&&info.source?info.source:"[unknown]";size_t length=strlen(name);if(length>PROFILE_SOURCE)length=PROFILE_SOURCE;
    while(length&&((unsigned char)name[length]&0xC0)==0x80)length--;memcpy(source,name,length);
    unsigned line=known&&info.linedefined>0?(unsigned)info.linedefined:0;
    for(unsigned i=0;i<ctx->profile.sites;i++){profile_site* site=&ctx->profile.site[i];if(site->kind==kind&&site->line==line&&!strcmp(site->source,source))return i;}
    unsigned index=ctx->profile.sites;
    if(index==PROFILE_SITES){profile_site* site=&ctx->profile.site[PROFILE_SITES];site->kind=9;strcpy_s(site->source,sizeof(site->source),"Other locations");return PROFILE_SITES;}
    profile_site* site=&ctx->profile.site[index];site->kind=kind;site->line=line;strcpy_s(site->source,sizeof(site->source),source);ctx->profile.sites++;return index;
}
static void profile_sample(run_context* ctx,unsigned index,double began,int failed){
    double elapsed=profile_clock()-began;if(elapsed<0)elapsed=0;
    script_profile* profile=&ctx->profile;profile_site* site=&profile->site[index];
    if(profile->calls<UINT32_MAX)profile->calls++;if(site->calls<UINT32_MAX)site->calls++;if(failed&&!stopped(ctx)&&site->errors<UINT32_MAX)site->errors++;
    profile->total_ms+=elapsed;site->total_ms+=elapsed;if(elapsed>profile->max_ms)profile->max_ms=elapsed;if(elapsed>site->max_ms)site->max_ms=elapsed;
}
