#define LZ4F_STATIC_LINKING_ONLY
#define ZSTD_STATIC_LINKING_ONLY
#include <lz4frame.h>
#include <zstd.h>

#define COMPRESSION_LIMIT (1024u*1024u)
#define COMPRESSION_FRAME_LIMIT (COMPRESSION_LIMIT+65536u)
#define COMPRESSION_META "Catfood codec state"
typedef __declspec(align(16)) struct compression_allocation {size_t size;} compression_allocation;
typedef struct compression_state {
    run_context* owner;
    LZ4F_cctx* lz4c;LZ4F_dctx* lz4d;
    ZSTD_CCtx* zstdc;ZSTD_DCtx* zstdd;
} compression_state;
/* Charge codec working memory to the same guard/profiler as Lua allocations. */
static void* compression_alloc(void* opaque,size_t size){
    if(size>SIZE_MAX-sizeof(compression_allocation))return NULL;
    size_t total=size+sizeof(compression_allocation);
    compression_allocation* block=limited_alloc(opaque,NULL,0,total);
    if(!block)return NULL;block->size=total;return block+1;
}
static void* compression_calloc(void* opaque,size_t size){void* result=compression_alloc(opaque,size);if(result)memset(result,0,size);return result;}
static void compression_free(void* opaque,void* value){if(value){compression_allocation* block=(compression_allocation*)value-1;limited_alloc(opaque,block,block->size,0);}}
static void compression_close(compression_state* state){
    if(state->lz4c){LZ4F_freeCompressionContext(state->lz4c);state->lz4c=NULL;}
    if(state->lz4d){LZ4F_freeDecompressionContext(state->lz4d);state->lz4d=NULL;}
    if(state->zstdc){ZSTD_freeCCtx(state->zstdc);state->zstdc=NULL;}
    if(state->zstdd){ZSTD_freeDCtx(state->zstdd);state->zstdd=NULL;}
}
static int compression_gc(lua_State* L){compression_close(lua_touserdata(L,1));return 0;}
static int compression_failure(lua_State* L,compression_state* state,const char* message){
    if(state)compression_close(state);lua_pushnil(L);lua_pushstring(L,message);return 2;
}
static const char* compression_budget(compression_state* state,ULONGLONG start){
    if(stopped(state->owner))return "script unloaded";
    if(GetTickCount64()-start>1000)return "compression processing limit exceeded";
    return NULL;
}
static int compression_run(lua_State* L,int decompress){
    luaL_checktype(L,1,LUA_TSTRING);luaL_checktype(L,2,LUA_TSTRING);
    size_t size,algorithm_size;const char* source=lua_tolstring(L,1,&size),*algorithm=lua_tolstring(L,2,&algorithm_size);
    int lz4=algorithm_size==3&&!memcmp(algorithm,"lz4",3),zstd=algorithm_size==4&&!memcmp(algorithm,"zstd",4);
    if(!lz4&&!zstd)return compression_failure(L,NULL,"compression algorithm must be lz4 or zstd");
    if(size>(decompress?COMPRESSION_FRAME_LIMIT:COMPRESSION_LIMIT))return compression_failure(L,NULL,"compression input exceeds its size limit");
    if(decompress){
        const unsigned char* p=(const unsigned char*)source;
        if(size<4||lz4&&(p[0]!=0x04||p[1]!=0x22||p[2]!=0x4d||p[3]!=0x18)||zstd&&(p[0]!=0x28||p[1]!=0xb5||p[2]!=0x2f||p[3]!=0xfd))return compression_failure(L,NULL,"input is not a supported compression frame");
    }
    compression_state* state=lua_newuserdata(L,sizeof(*state));memset(state,0,sizeof(*state));state->owner=context(L);
    luaL_getmetatable(L,COMPRESSION_META);lua_setmetatable(L,-2);
    ULONGLONG start=GetTickCount64();const char* error=compression_budget(state,start);if(error)return compression_failure(L,state,error);
    LZ4F_CustomMem lz4_memory={compression_alloc,compression_calloc,compression_free,state->owner};
    ZSTD_customMem zstd_memory={compression_alloc,compression_free,state->owner};
    size_t capacity,used=0,result=0,pos=0;
    LZ4F_preferences_t prefs=LZ4F_INIT_PREFERENCES;
    prefs.frameInfo.blockSizeID=LZ4F_max64KB;prefs.frameInfo.blockMode=LZ4F_blockIndependent;prefs.frameInfo.contentSize=size;
    prefs.frameInfo.contentChecksumFlag=LZ4F_contentChecksumEnabled;prefs.frameInfo.blockChecksumFlag=LZ4F_blockChecksumEnabled;
    capacity=decompress?COMPRESSION_LIMIT+1:lz4?LZ4F_compressFrameBound(size,&prefs):ZSTD_compressBound(size);
    if(capacity>COMPRESSION_FRAME_LIMIT)return compression_failure(L,state,"compression output exceeds its size limit");
    if(decompress&&lz4){
        state->lz4d=LZ4F_createDecompressionContext_advanced(lz4_memory,LZ4F_VERSION);
        if(!state->lz4d)return compression_failure(L,state,"compression memory allocation failed or memory guard exceeded");
        LZ4F_frameInfo_t info=LZ4F_INIT_FRAMEINFO;pos=size;
        result=LZ4F_getFrameInfo(state->lz4d,&info,source,&pos);
        if(LZ4F_isError(result))return compression_failure(L,state,LZ4F_getErrorName(result));
        if(info.contentSize>COMPRESSION_LIMIT||info.blockSizeID>LZ4F_max1MB)return compression_failure(L,state,"LZ4 content or block size exceeds 1 MiB");
        if(info.dictID)return compression_failure(L,state,"compression dictionaries are unavailable");
        if(info.contentSize)capacity=(size_t)info.contentSize+1;
    }else if(decompress){
        ZSTD_frameHeader info;result=ZSTD_getFrameHeader(&info,source,size);
        if(ZSTD_isError(result))return compression_failure(L,state,ZSTD_getErrorName(result));
        if(result)return compression_failure(L,state,"truncated compression frame");
        if(info.windowSize>COMPRESSION_LIMIT||info.frameContentSize!=ZSTD_CONTENTSIZE_UNKNOWN&&info.frameContentSize>COMPRESSION_LIMIT)return compression_failure(L,state,"Zstandard content or window exceeds 1 MiB");
        if(info.dictID)return compression_failure(L,state,"compression dictionaries are unavailable");
        if(info.frameContentSize!=ZSTD_CONTENTSIZE_UNKNOWN)capacity=(size_t)info.frameContentSize+1;
    }
    char* output=lua_newuserdata(L,capacity?capacity:1);
    if(!decompress){
        if(lz4){
            state->lz4c=LZ4F_createCompressionContext_advanced(lz4_memory,LZ4F_VERSION);
            if(!state->lz4c)return compression_failure(L,state,"compression memory allocation failed or memory guard exceeded");
            result=LZ4F_compressFrame_usingCDict(state->lz4c,output,capacity,source,size,NULL,&prefs);
            if(LZ4F_isError(result))return compression_failure(L,state,LZ4F_getErrorName(result));
        }else{
            state->zstdc=ZSTD_createCCtx_advanced(zstd_memory);
            if(!state->zstdc)return compression_failure(L,state,"compression memory allocation failed or memory guard exceeded");
            result=ZSTD_CCtx_setParameter(state->zstdc,ZSTD_c_compressionLevel,3);if(ZSTD_isError(result))return compression_failure(L,state,ZSTD_getErrorName(result));
            result=ZSTD_CCtx_setParameter(state->zstdc,ZSTD_c_windowLog,20);if(ZSTD_isError(result))return compression_failure(L,state,ZSTD_getErrorName(result));
            result=ZSTD_CCtx_setParameter(state->zstdc,ZSTD_c_checksumFlag,1);if(ZSTD_isError(result))return compression_failure(L,state,ZSTD_getErrorName(result));
            result=ZSTD_compress2(state->zstdc,output,capacity,source,size);
            if(ZSTD_isError(result))return compression_failure(L,state,ZSTD_getErrorName(result));
        }
        used=result;
    }else if(lz4){
        for(;;){
            error=compression_budget(state,start);if(error)return compression_failure(L,state,error);
            size_t input_size=size-pos;if(input_size>65536)input_size=65536;
            size_t output_size=capacity-used;if(output_size>65536)output_size=65536;
            result=LZ4F_decompress(state->lz4d,output+used,&output_size,source+pos,&input_size,NULL);pos+=input_size;used+=output_size;
            if(LZ4F_isError(result))return compression_failure(L,state,LZ4F_getErrorName(result));
            if(used>COMPRESSION_LIMIT)return compression_failure(L,state,"decompressed output exceeds 1 MiB");
            if(result==0){if(pos!=size)return compression_failure(L,state,"trailing bytes or multiple compression frames");break;}
            if(!input_size&&!output_size)return compression_failure(L,state,"truncated compression frame");
        }
    }else{
        state->zstdd=ZSTD_createDCtx_advanced(zstd_memory);
        if(!state->zstdd)return compression_failure(L,state,"compression memory allocation failed or memory guard exceeded");
        result=ZSTD_DCtx_setParameter(state->zstdd,ZSTD_d_windowLogMax,20);if(ZSTD_isError(result))return compression_failure(L,state,ZSTD_getErrorName(result));
        ZSTD_inBuffer input={source,size,0};
        for(;;){
            error=compression_budget(state,start);if(error)return compression_failure(L,state,error);
            size_t room=capacity-used;if(room>65536)room=65536;ZSTD_outBuffer out={output+used,room,0};size_t previous=input.pos;
            result=ZSTD_decompressStream(state->zstdd,&out,&input);used+=out.pos;
            if(ZSTD_isError(result))return compression_failure(L,state,ZSTD_getErrorName(result));
            if(used>COMPRESSION_LIMIT)return compression_failure(L,state,"decompressed output exceeds 1 MiB");
            if(result==0){if(input.pos!=size)return compression_failure(L,state,"trailing bytes or multiple compression frames");break;}
            if(input.pos==previous&&!out.pos)return compression_failure(L,state,"truncated compression frame");
        }
    }
    error=compression_budget(state,start);if(error)return compression_failure(L,state,error);
    compression_close(state);lua_pushlstring(L,output,used);return 1;
}
static int compression_compress(lua_State* L){return compression_run(L,0);}
static int compression_decompress(lua_State* L){return compression_run(L,1);}
static void initialize_compression(lua_State* L){
    static const luaL_Reg functions[]={{"compress",compression_compress},{"decompress",compression_decompress},{NULL,NULL}};
    luaL_newmetatable(L,COMPRESSION_META);lua_pushcfunction(L,compression_gc);lua_setfield(L,-2,"__gc");lua_pop(L,1);
    luaL_register(L,"__catfood_compression",functions);lua_pop(L,1);
}
