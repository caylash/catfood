/* Paths are opened without following reparse points; ancestor handles prevent
 * replacement while an operation is using their names. Config roots stay private. */
#include <bcrypt.h>
#define STORAGE_FILE_LIMIT 1048576u
#define STORAGE_TOTAL_LIMIT (32u*1048576u)
#define STORAGE_ENTRIES 512
typedef struct storage_path { wchar_t text[2048];HANDLE locks[64];unsigned count; } storage_path;
typedef struct storage_result { int kind,boolean;char* bytes;size_t length;WIN32_FILE_ATTRIBUTE_DATA info;wchar_t* names;unsigned count;const char* error; } storage_result;
static const char* storage_error(DWORD code){switch(code){case ERROR_FILE_NOT_FOUND:case ERROR_PATH_NOT_FOUND:return "not found";case ERROR_ALREADY_EXISTS:case ERROR_FILE_EXISTS:return "already exists";case ERROR_DIR_NOT_EMPTY:return "folder is not empty";case ERROR_SHARING_VIOLATION:case ERROR_LOCK_VIOLATION:return "workspace entry is busy";case ERROR_ACCESS_DENIED:return "access denied";default:return "workspace operation failed";}}
static int storage_component(const wchar_t* value,size_t length){
    if(!length||length>128||value[length-1]==L'.'||value[length-1]==L' ')return 0;
    for(size_t i=0;i<length;i++)if(value[i]<32||value[i]==127||wcschr(L"<>:\"/\\|?*",value[i]))return 0;
    wchar_t base[129];size_t n=0;while(n<length&&value[n]!=L'.'){base[n]=value[n];n++;}base[n]=0;
    if(!_wcsicmp(base,L"CON")||!_wcsicmp(base,L"PRN")||!_wcsicmp(base,L"AUX")||!_wcsicmp(base,L"NUL")||!_wcsicmp(base,L"CONIN$")||!_wcsicmp(base,L"CONOUT$"))return 0;
    if(n==4&&(!_wcsnicmp(base,L"COM",3)||!_wcsnicmp(base,L"LPT",3))&&(base[3]>=L'0'&&base[3]<=L'9'||base[3]==0xb9||base[3]==0xb2||base[3]==0xb3))return 0;
    return 1;
}
static void storage_unlock(storage_path* path){while(path->count)CloseHandle(path->locks[--path->count]);}
static int storage_directory(storage_path* path,int create,const char** error){
    if(path->count>=64){*error="workspace path is too deep";return 0;}
    if(create&&!CreateDirectoryW(path->text,NULL)&&GetLastError()!=ERROR_ALREADY_EXISTS){*error=storage_error(GetLastError());return 0;}
    HANDLE h=CreateFileW(path->text,FILE_READ_ATTRIBUTES,FILE_SHARE_READ,NULL,OPEN_EXISTING,FILE_FLAG_BACKUP_SEMANTICS|FILE_FLAG_OPEN_REPARSE_POINT,NULL);
    if(h==INVALID_HANDLE_VALUE){*error=storage_error(GetLastError());return 0;}
    BY_HANDLE_FILE_INFORMATION info;
    if(!GetFileInformationByHandle(h,&info)||(info.dwFileAttributes&FILE_ATTRIBUTE_REPARSE_POINT)||!(info.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)){CloseHandle(h);*error="workspace links and non-folder ancestors are not allowed";return 0;}
    path->locks[path->count++]=h;return 1;
}
static int storage_root(storage_path* path,const wchar_t* root,const char** error){
    size_t length=wcslen(root);if(length<3||length>1400||root[1]!=L':'||root[2]!=L'\\'||!((root[0]>=L'A'&&root[0]<=L'Z')||(root[0]>=L'a'&&root[0]<=L'z'))){*error="invalid workspace root";return 0;}
    path->text[0]=root[0];path->text[1]=L':';path->text[2]=L'\\';path->text[3]=0;
    if(GetDriveTypeW(path->text)==DRIVE_REMOTE){*error="workspace storage must be on a local drive";return 0;}
    if(!storage_directory(path,0,error))return 0;
    for(size_t offset=3;offset<length;){size_t end=offset;while(end<length&&root[end]!=L'\\')end++;
        if(!storage_component(root+offset,end-offset)){*error="invalid workspace root";return 0;}
        wcsncpy_s(path->text,2048,root,end);if(!storage_directory(path,1,error))return 0;offset=end+1;
    }return 1;
}
static int storage_resolve(storage_path* path,const wchar_t* root,const wchar_t* relative,const char** error){
    if(!storage_root(path,root,error))return 0;unsigned depth=0;
    for(const wchar_t* part=relative;*part;){const wchar_t* end=part;while(*end&&*end!=L'/'&&*end!=L'\\')end++;
        size_t length=(size_t)(end-part),used=wcslen(path->text);
        if(!storage_component(part,length)||++depth>8||used+length+2>=2048||(*end&&!end[1])){*error="invalid workspace-relative path";return 0;}
        path->text[used++]=L'\\';memcpy(path->text+used,part,length*sizeof(wchar_t));path->text[used+length]=0;
        if(*end&&!storage_directory(path,0,error))return 0;part=*end?end+1:end;
    }return 1;
}
static HANDLE storage_open(const wchar_t* path,DWORD access,BY_HANDLE_FILE_INFORMATION* info,const char** error){
    HANDLE file=CreateFileW(path,access,FILE_SHARE_READ,NULL,OPEN_EXISTING,FILE_FLAG_OPEN_REPARSE_POINT|FILE_FLAG_BACKUP_SEMANTICS,NULL);
    if(file==INVALID_HANDLE_VALUE){*error=storage_error(GetLastError());return INVALID_HANDLE_VALUE;}
    if(!GetFileInformationByHandle(file,info)||(info->dwFileAttributes&FILE_ATTRIBUTE_REPARSE_POINT)||(!(info->dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)&&info->nNumberOfLinks!=1)){CloseHandle(file);*error="workspace links are not allowed";return INVALID_HANDLE_VALUE;}return file;
}
static int storage_scan(const wchar_t* root,unsigned depth,unsigned* entries,ULONGLONG* bytes,const char** error){
    wchar_t pattern[2048];if(wcslen(root)+3>=2048){*error="workspace path is too long";return 0;}swprintf_s(pattern,2048,L"%ls\\*",root);
    WIN32_FIND_DATAW data;HANDLE find=FindFirstFileW(pattern,&data);if(find==INVALID_HANDLE_VALUE){DWORD code=GetLastError();if(code==ERROR_FILE_NOT_FOUND)return 1;*error=storage_error(code);return 0;}int ok=1;
    do{if(!wcscmp(data.cFileName,L".")||!wcscmp(data.cFileName,L".."))continue;
        if(++*entries>STORAGE_ENTRIES||depth>=8||(data.dwFileAttributes&FILE_ATTRIBUTE_REPARSE_POINT)){*error="workspace entry, depth or link limit exceeded";ok=0;break;}
        wchar_t child[2048];if(wcslen(root)+wcslen(data.cFileName)+2>=2048){*error="workspace path is too long";ok=0;break;}swprintf_s(child,2048,L"%ls\\%ls",root,data.cFileName);
        BY_HANDLE_FILE_INFORMATION info;HANDLE h=storage_open(child,FILE_READ_ATTRIBUTES,&info,error);if(h==INVALID_HANDLE_VALUE){ok=0;break;}
        if(info.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)ok=storage_scan(child,depth+1,entries,bytes,error);else *bytes+=((ULONGLONG)info.nFileSizeHigh<<32)|info.nFileSizeLow;
        CloseHandle(h);if(*bytes>STORAGE_TOTAL_LIMIT){*error="workspace storage quota exceeded";ok=0;}if(!ok)break;
    }while(FindNextFileW(find,&data));DWORD code=GetLastError();FindClose(find);if(ok&&code!=ERROR_NO_MORE_FILES){*error=storage_error(code);return 0;}return ok;
}
static int storage_read(const wchar_t* path,storage_result* result){
    BY_HANDLE_FILE_INFORMATION info;HANDLE file=storage_open(path,GENERIC_READ,&info,&result->error);if(file==INVALID_HANDLE_VALUE)return 0;
    if((info.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)||info.nFileSizeHigh||info.nFileSizeLow>STORAGE_FILE_LIMIT){CloseHandle(file);result->error="expected a file of at most 1 MiB";return 0;}
    result->length=info.nFileSizeLow;result->bytes=HeapAlloc(GetProcessHeap(),0,result->length?result->length:1);
    if(!result->bytes){CloseHandle(file);result->error="out of memory";return 0;}DWORD read=0;int ok=ReadFile(file,result->bytes,(DWORD)result->length,&read,NULL)&&read==result->length;CloseHandle(file);
    if(!ok){result->error="workspace read failed";return 0;}result->kind=2;return 1;
}
static int storage_write(const wchar_t* target,const char* bytes,size_t length,const char** error){
    wchar_t temporary[2048];wcsncpy_s(temporary,2048,target,_TRUNCATE);wchar_t* slash=wcsrchr(temporary,L'\\');if(!slash){*error="invalid workspace path";return 0;}
    unsigned char random[16];if(BCryptGenRandom(NULL,random,sizeof(random),BCRYPT_USE_SYSTEM_PREFERRED_RNG)<0){*error="secure temporary file unavailable";return 0;}
    wcscpy_s(slash+1,2048-(slash+1-temporary),L".catfood-");size_t used=wcslen(temporary);for(int i=0;i<16;i++){temporary[used++]=L"0123456789abcdef"[random[i]>>4];temporary[used++]=L"0123456789abcdef"[random[i]&15];}temporary[used]=0;
    HANDLE file=CreateFileW(temporary,GENERIC_WRITE,0,NULL,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,NULL);if(file==INVALID_HANDLE_VALUE){*error=storage_error(GetLastError());return 0;}
    DWORD written=0;int ok=WriteFile(file,bytes,(DWORD)length,&written,NULL)&&written==length&&FlushFileBuffers(file);CloseHandle(file);
    if(ok)ok=MoveFileExW(temporary,target,MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH)!=0;
    if(!ok){*error=storage_error(GetLastError());DeleteFileW(temporary);}return ok;
}
static int storage_build_result(lua_State* L){
    storage_result* r=lua_touserdata(L,1);if(r->error){lua_pushnil(L);lua_pushstring(L,r->error);return 2;}
    if(r->kind==2){lua_pushlstring(L,r->bytes,r->length);return 1;}
    if(r->kind==3){lua_createtable(L,(int)r->count,0);for(unsigned i=0;i<r->count;i++){const wchar_t* name=r->names+i*260;network_wide(L,name,wcslen(name));lua_rawseti(L,-2,(int)i+1);}return 1;}
    if(r->kind==4){lua_createtable(L,0,4);int folder=(r->info.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)!=0;lua_pushstring(L,folder?"folder":"file");lua_setfield(L,-2,"type");if(!folder){lua_pushnumber(L,(lua_Number)(((ULONGLONG)r->info.nFileSizeHigh<<32)|r->info.nFileSizeLow));lua_setfield(L,-2,"size");}
        ULARGE_INTEGER stamp;stamp.LowPart=r->info.ftCreationTime.dwLowDateTime;stamp.HighPart=r->info.ftCreationTime.dwHighDateTime;lua_pushnumber(L,(double)stamp.QuadPart/10000000.0-11644473600.0);lua_setfield(L,-2,"created");stamp.LowPart=r->info.ftLastWriteTime.dwLowDateTime;stamp.HighPart=r->info.ftLastWriteTime.dwHighDateTime;lua_pushnumber(L,(double)stamp.QuadPart/10000000.0-11644473600.0);lua_setfield(L,-2,"modified");return 1;}
    lua_pushboolean(L,r->boolean);return 1;
}
static int storage_call(lua_State* L){
    run_context* ctx=context(L);if(!ctx->managed||!ctx->storage_root[0]||!ctx->document_id[0])return luaL_error(L,"storage requires managed Execute with a script identity");
    luaL_checktype(L,1,LUA_TBOOLEAN);int config=lua_toboolean(L,1);luaL_checktype(L,2,LUA_TSTRING);const char* op=lua_tostring(L,2);
    luaL_checktype(L,3,LUA_TSTRING);size_t length=0;const char* relative=lua_tolstring(L,3,&length);wchar_t name[1025],other[1025]={0},root[1401];
    int n=length?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,relative,(int)min(length,4097),name,1024):0;
    if(length>4096||memchr(relative,0,length)||(length&&!n))return luaL_error(L,"path must be valid UTF-8 of at most 1024 UTF-16 units");name[n]=0;
    int writing=!strcmp(op,"write")||!strcmp(op,"append"),moving=!strcmp(op,"rename")||!strcmp(op,"copy");const char* content=NULL;size_t content_length=0;
    if(writing){luaL_checktype(L,4,LUA_TSTRING);content=lua_tolstring(L,4,&content_length);if(content_length>STORAGE_FILE_LIMIT)return luaL_error(L,"file content exceeds 1 MiB");}
    if(moving){luaL_checktype(L,4,LUA_TSTRING);size_t bytes=0;const char* text=lua_tolstring(L,4,&bytes);int count=bytes&&bytes<=4096?MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,text,(int)bytes,other,1024):0;if(!count||memchr(text,0,bytes))return luaL_error(L,"invalid destination path");other[count]=0;}
    if(config)swprintf_s(root,1401,L"%ls\\configs\\%hs",ctx->storage_root,ctx->document_id);else swprintf_s(root,1401,L"%ls\\workspace",ctx->storage_root);
    storage_result result={0};storage_path path={0},destination={0};HANDLE mutex=CreateMutexW(NULL,FALSE,L"Local\\CatfoodWorkspaceStorage");
    DWORD wait=mutex?WaitForSingleObject(mutex,0):WAIT_FAILED;int locked=wait==WAIT_OBJECT_0||wait==WAIT_ABANDONED;
    if(!locked){result.error="workspace storage is busy";goto done;}
    if(!storage_resolve(&path,root,name,&result.error))goto done;
    if(!name[0]&&strcmp(op,"list")&&strcmp(op,"stat")&&strcmp(op,"isfolder")){result.error="operation requires a nonempty relative path";goto done;}
    if(moving&&(!other[0]||!storage_resolve(&destination,root,other,&result.error)))goto done;
    if(!strcmp(op,"read")){storage_read(path.text,&result);goto done;}
    if(writing||moving||!strcmp(op,"mkdir")){
        unsigned entries=0;ULONGLONG bytes=0;if(!storage_scan(root,0,&entries,&bytes,&result.error))goto done;
        if(writing){
            storage_result old={0};if(!strcmp(op,"append")){if(!storage_read(path.text,&old)&&strcmp(old.error,"not found")){result.error=old.error;if(old.bytes)HeapFree(GetProcessHeap(),0,old.bytes);goto done;}}
            BY_HANDLE_FILE_INFORMATION info;const char* problem=NULL;HANDLE existing=storage_open(path.text,FILE_READ_ATTRIBUTES,&info,&problem);ULONGLONG previous=0;
            if(existing!=INVALID_HANDLE_VALUE){CloseHandle(existing);if(info.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY){result.error="expected a file";if(old.bytes)HeapFree(GetProcessHeap(),0,old.bytes);goto done;}previous=((ULONGLONG)info.nFileSizeHigh<<32)|info.nFileSizeLow;}
            else if(strcmp(problem,"not found")){result.error=problem;if(old.bytes)HeapFree(GetProcessHeap(),0,old.bytes);goto done;}
            size_t total=old.length+content_length;
            if(total>STORAGE_FILE_LIMIT||bytes-previous+total>STORAGE_TOTAL_LIMIT||(existing==INVALID_HANDLE_VALUE&&entries>=STORAGE_ENTRIES)){result.error="workspace file or storage quota exceeded";if(old.bytes)HeapFree(GetProcessHeap(),0,old.bytes);goto done;}
            if(old.length){result.bytes=HeapAlloc(GetProcessHeap(),0,total?total:1);if(result.bytes){memcpy(result.bytes,old.bytes,old.length);memcpy(result.bytes+old.length,content,content_length);}else result.error="out of memory";}
            if(old.bytes)HeapFree(GetProcessHeap(),0,old.bytes);if(result.error)goto done;
            result.boolean=storage_write(path.text,result.bytes?result.bytes:content,total,&result.error);goto done;
        }
        if(!strcmp(op,"mkdir")){if(entries>=STORAGE_ENTRIES){result.error="workspace entry limit reached";goto done;}result.boolean=CreateDirectoryW(path.text,NULL)!=0;if(!result.boolean)result.error=storage_error(GetLastError());goto done;}
        BY_HANDLE_FILE_INFORMATION info;HANDLE h=storage_open(path.text,FILE_READ_ATTRIBUTES,&info,&result.error);if(h==INVALID_HANDLE_VALUE)goto done;CloseHandle(h);
        if(!strcmp(op,"rename")&&(info.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)){
            unsigned depth=1,children=0;ULONGLONG child_bytes=0;for(const wchar_t* p=other;*p;p++)if(*p==L'/'||*p==L'\\')depth++;
            if(!storage_scan(path.text,depth,&children,&child_bytes,&result.error))goto done;
        }
        if(!strcmp(op,"copy")){
            if(entries>=STORAGE_ENTRIES||(info.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)||info.nFileSizeHigh||info.nFileSizeLow>STORAGE_FILE_LIMIT||bytes+info.nFileSizeLow>STORAGE_TOTAL_LIMIT){result.error="copy exceeds workspace file or storage limits";goto done;}
            /* Copy from a locked source into a new destination; never follows a destination link. */
            if(!storage_read(path.text,&result))goto done;result.kind=0;
            HANDLE output=CreateFileW(destination.text,GENERIC_WRITE,0,NULL,CREATE_NEW,FILE_FLAG_OPEN_REPARSE_POINT,NULL);
            if(output==INVALID_HANDLE_VALUE){result.error=storage_error(GetLastError());goto done;}DWORD wrote=0;result.boolean=WriteFile(output,result.bytes,(DWORD)result.length,&wrote,NULL)&&wrote==result.length&&FlushFileBuffers(output);CloseHandle(output);if(!result.boolean){result.error="workspace copy failed";DeleteFileW(destination.text);}goto done;
        }
        result.boolean=MoveFileExW(path.text,destination.text,MOVEFILE_WRITE_THROUGH)!=0;if(!result.boolean)result.error=storage_error(GetLastError());goto done;
    }
    {
        BY_HANDLE_FILE_INFORMATION info;HANDLE h=storage_open(path.text,FILE_READ_ATTRIBUTES,&info,&result.error);
        if(h==INVALID_HANDLE_VALUE){if((!strcmp(op,"isfile")||!strcmp(op,"isfolder"))&&!strcmp(result.error,"not found"))result.error=NULL;goto done;}
        int folder=(info.dwFileAttributes&FILE_ATTRIBUTE_DIRECTORY)!=0;
        if(!strcmp(op,"stat")){result.kind=4;result.info.dwFileAttributes=info.dwFileAttributes;result.info.nFileSizeHigh=info.nFileSizeHigh;result.info.nFileSizeLow=info.nFileSizeLow;result.info.ftCreationTime=info.ftCreationTime;result.info.ftLastWriteTime=info.ftLastWriteTime;}
        else if(!strcmp(op,"isfile"))result.boolean=!folder;else if(!strcmp(op,"isfolder"))result.boolean=folder;
        else if(!strcmp(op,"list")&&folder){
            result.names=HeapAlloc(GetProcessHeap(),HEAP_ZERO_MEMORY,STORAGE_ENTRIES*260*sizeof(wchar_t));
            if(!result.names)result.error="out of memory";else{
                wchar_t pattern[2048];swprintf_s(pattern,2048,L"%ls\\*",path.text);WIN32_FIND_DATAW data;HANDLE find=FindFirstFileW(pattern,&data);
                if(find==INVALID_HANDLE_VALUE){if(GetLastError()!=ERROR_FILE_NOT_FOUND)result.error=storage_error(GetLastError());}
                else{do{if(!wcscmp(data.cFileName,L".")||!wcscmp(data.cFileName,L".."))continue;if(result.count==STORAGE_ENTRIES){result.error="workspace entry limit exceeded";break;}wcscpy_s(result.names+result.count++*260,260,data.cFileName);}while(FindNextFileW(find,&data));DWORD code=GetLastError();FindClose(find);if(!result.error&&code!=ERROR_NO_MORE_FILES)result.error=storage_error(code);}result.kind=3;
            }
        }else if(!strcmp(op,"delete")&&!folder||!strcmp(op,"rmdir")&&folder){CloseHandle(h);h=INVALID_HANDLE_VALUE;result.boolean=folder?RemoveDirectoryW(path.text):DeleteFileW(path.text);if(!result.boolean)result.error=storage_error(GetLastError());}
        else result.error="workspace entry has the wrong type";
        if(h!=INVALID_HANDLE_VALUE)CloseHandle(h);
    }
done:
    storage_unlock(&destination);storage_unlock(&path);if(locked)ReleaseMutex(mutex);if(mutex)CloseHandle(mutex);
    if((!strcmp(op,"isfile")||!strcmp(op,"isfolder"))&&result.error&&!strcmp(result.error,"not found"))result.error=NULL;
    lua_settop(L,0);
    lua_pushcfunction(L,storage_build_result);lua_pushlightuserdata(L,&result);int failure=lua_pcall(L,1,LUA_MULTRET,0);
    if(result.bytes)HeapFree(GetProcessHeap(),0,result.bytes);if(result.names)HeapFree(GetProcessHeap(),0,result.names);
    if(failure)return lua_error(L);return lua_gettop(L);
}
static void initialize_storage(lua_State* L){lua_pushcfunction(L,storage_call);lua_setglobal(L,"__catfood_storage");}
