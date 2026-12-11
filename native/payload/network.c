#define UNICODE
#define _UNICODE
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#endif
#include "network.h"
#include <winhttp.h>
#include <intrin.h>
#include <stddef.h>

/* Completion callbacks use only Win32 allocation/atomics: WinHTTP/DNS threads
 * do not have the manually mapped payload's private CRT TLS block. */
typedef struct net_socket {
    unsigned id,read_owner,write_owner;
    SOCKET fd;
    int udp,family,timeout,bound,connected,listening;
    unsigned buffered,offset;
    char buffer[4096];
} net_socket;
struct net_state {
    volatile LONG refs,jobs_alive;
    unsigned serial;
    net_job* jobs[NET_JOB_LIMIT];
    net_socket sockets[NET_SOCKET_LIMIT];
};
static volatile LONG all_jobs_alive;
struct net_job {
    volatile LONG refs,notice;
    net_state* state;
    unsigned id,owner,socket_id;
    ULONGLONG deadline;
    int dns,binding,phase,finished;
    DWORD failure,received,status;
    const char* error;
    HINTERNET session,connection,request;
    char* input;
    char* output;
    size_t input_length,length;
    wchar_t* raw_headers;
    wchar_t* request_headers;
    wchar_t status_text[256];
    OVERLAPPED lookup;
    HANDLE lookup_handle;
    ADDRINFOEXW *addresses,*next_address;
    ADDRINFOEXW hints;
    wchar_t* host;
    wchar_t service[8];
};
static void* allocate(size_t bytes){return HeapAlloc(GetProcessHeap(),HEAP_ZERO_MEMORY,bytes);}
static void discard(void* data){if(data)HeapFree(GetProcessHeap(),0,data);}
static void copy_bytes(void* target,const void* source,size_t count){if(count)__movsb((unsigned char*)target,(const unsigned char*)source,count);}
static size_t wide_length(const wchar_t* text){size_t count=0;if(text)while(text[count])count++;return count;}
static wchar_t* wide_copy(const wchar_t* text,size_t count){wchar_t* result=(wchar_t*)allocate((count+1)*sizeof(wchar_t));if(result)copy_bytes(result,text,count*sizeof(wchar_t));return result;}
static const char* socket_error(int code){
    switch(code){case WSAETIMEDOUT:return "timeout";case WSAECONNREFUSED:return "connection refused";case WSAECONNRESET:case WSAENOTCONN:case WSAESHUTDOWN:return "closed";case WSAHOST_NOT_FOUND:case WSANO_DATA:return "host not found";case WSAEMSGSIZE:return "message too long";case WSAEADDRINUSE:return "address already in use";case WSAEAFNOSUPPORT:return "address family unavailable";case WSAENETUNREACH:case WSAEHOSTUNREACH:return "network unreachable";default:return "socket operation failed";}
}
static const char* http_error(DWORD code){
    switch(code){case ERROR_WINHTTP_TIMEOUT:return "timeout";case ERROR_WINHTTP_NAME_NOT_RESOLVED:return "host not found";case ERROR_WINHTTP_SECURE_FAILURE:return "TLS certificate validation failed";case ERROR_WINHTTP_CANNOT_CONNECT:return "connection failed";case ERROR_WINHTTP_OPERATION_CANCELLED:return "cancelled";case ERROR_WINHTTP_CONNECTION_ERROR:return "connection closed";default:return "HTTP transport failed";}
}
net_state* net_create(void){
    WSADATA data;if(WSAStartup(MAKEWORD(2,2),&data))return NULL;
    net_state* state=(net_state*)allocate(sizeof(*state));
    if(!state){WSACleanup();return NULL;}state->refs=1;
    for(int i=0;i<NET_SOCKET_LIMIT;i++)state->sockets[i].fd=INVALID_SOCKET;
    return state;
}
void net_release(net_state* state){if(state&&InterlockedDecrement(&state->refs)==0){WSACleanup();discard(state);}}
static void job_release(net_job* job){
    if(InterlockedDecrement(&job->refs)!=0)return;
    net_state* state=job->state;
    if(job->addresses)FreeAddrInfoExW(job->addresses);
    discard(job->host);discard(job->input);discard(job->output);discard(job->raw_headers);discard(job->request_headers);discard(job);
    InterlockedDecrement(&state->jobs_alive);InterlockedDecrement(&all_jobs_alive);net_release(state);
}
static net_socket* find_socket(net_state* state,unsigned id){for(int i=0;i<NET_SOCKET_LIMIT;i++)if(id&&state->sockets[i].id==id)return &state->sockets[i];return NULL;}
static net_job* find_job(net_state* state,unsigned id){for(int i=0;i<NET_JOB_LIMIT;i++)if(state->jobs[i]&&state->jobs[i]->id==id)return state->jobs[i];return NULL;}
static unsigned next_id(net_state* state){if(++state->serial==0)++state->serial;return state->serial;}
static net_job* new_job(net_state* state,unsigned owner,const char** error){
    if(InterlockedCompareExchange(&state->jobs_alive,0,0)>=NET_JOB_LIMIT||InterlockedCompareExchange(&all_jobs_alive,0,0)>=NET_JOB_LIMIT*8){*error="network operation limit reached";return NULL;}
    int slot=-1;for(int i=0;i<NET_JOB_LIMIT;i++)if(!state->jobs[i]){slot=i;break;}
    if(slot<0){*error="network operation limit reached";return NULL;}
    net_job* job=(net_job*)allocate(sizeof(*job));if(!job){*error="out of memory";return NULL;}
    job->refs=1;job->state=state;job->owner=owner;job->id=next_id(state);InterlockedIncrement(&state->refs);InterlockedIncrement(&state->jobs_alive);InterlockedIncrement(&all_jobs_alive);state->jobs[slot]=job;return job;
}
static void close_http(net_job* job){
    HINTERNET request=job->request;job->request=NULL;if(request)WinHttpCloseHandle(request);
    if(job->connection){WinHttpCloseHandle(job->connection);job->connection=NULL;}
    if(job->session){WinHttpCloseHandle(job->session);job->session=NULL;}
}
void net_job_drop(net_state* state,unsigned id){
    for(int i=0;i<NET_JOB_LIMIT;i++)if(state->jobs[i]&&state->jobs[i]->id==id){
        net_job* job=state->jobs[i];state->jobs[i]=NULL;
        if(job->dns){if(job->lookup_handle&&InterlockedCompareExchange(&job->notice,0,0)==0)GetAddrInfoExCancel(&job->lookup_handle);}
        else close_http(job);
        job_release(job);return;
    }
}
void net_socket_close(net_state* state,unsigned id){
    net_socket* socket=find_socket(state,id);if(!socket)return;
    for(int i=0;i<NET_JOB_LIMIT;i++)if(state->jobs[i]&&state->jobs[i]->socket_id==id)net_job_drop(state,state->jobs[i]->id);
    SOCKET fd=socket->fd;socket->fd=INVALID_SOCKET;socket->id=0;socket->read_owner=socket->write_owner=0;socket->buffered=socket->offset=0;
    if(fd!=INVALID_SOCKET)closesocket(fd);
}
void net_abort(net_state* state){if(!state)return;for(int i=0;i<NET_JOB_LIMIT;i++)if(state->jobs[i])net_job_drop(state,state->jobs[i]->id);for(int i=0;i<NET_SOCKET_LIMIT;i++)if(state->sockets[i].id)net_socket_close(state,state->sockets[i].id);}
void net_cancel_task(net_state* state,unsigned owner){
    if(!state||!owner)return;
    for(int i=0;i<NET_JOB_LIMIT;i++)if(state->jobs[i]&&state->jobs[i]->owner==owner){unsigned socket_id=state->jobs[i]->socket_id;net_job_drop(state,state->jobs[i]->id);if(socket_id)net_socket_close(state,socket_id);}
    for(int i=0;i<NET_SOCKET_LIMIT;i++)if(state->sockets[i].id&&(state->sockets[i].read_owner==owner||state->sockets[i].write_owner==owner))net_socket_close(state,state->sockets[i].id);
}
static void CALLBACK http_notice(HINTERNET handle,DWORD_PTR context,DWORD status,void* information,DWORD length){
    (void)handle;net_job* job=(net_job*)context;if(!job)return;
    if(status==WINHTTP_CALLBACK_STATUS_HANDLE_CLOSING){job_release(job);return;}
    if(status==WINHTTP_CALLBACK_STATUS_REQUEST_ERROR){job->failure=information?((WINHTTP_ASYNC_RESULT*)information)->dwError:ERROR_WINHTTP_INTERNAL_ERROR;}
    else if(status==WINHTTP_CALLBACK_STATUS_READ_COMPLETE)job->received=length;
    else if(status!=WINHTTP_CALLBACK_STATUS_SENDREQUEST_COMPLETE&&status!=WINHTTP_CALLBACK_STATUS_HEADERS_AVAILABLE)return;
    InterlockedExchange(&job->notice,(LONG)status);
}
unsigned net_http_begin(net_state* state,unsigned owner,const wchar_t* url,const wchar_t* method,const wchar_t* headers,const char* body,size_t length,unsigned timeout_ms,const char** error){
    URL_COMPONENTS parsed={0};parsed.dwStructSize=sizeof(parsed);parsed.dwSchemeLength=parsed.dwHostNameLength=parsed.dwUrlPathLength=parsed.dwExtraInfoLength=parsed.dwUserNameLength=parsed.dwPasswordLength=(DWORD)-1;
    if(!WinHttpCrackUrl(url,0,0,&parsed)||!parsed.dwHostNameLength||!parsed.nPort||(parsed.nScheme!=INTERNET_SCHEME_HTTP&&parsed.nScheme!=INTERNET_SCHEME_HTTPS)||parsed.dwUserNameLength||parsed.dwPasswordLength){*error="invalid HTTP URL";return 0;}
    net_job* job=new_job(state,owner,error);if(!job)return 0;
    job->deadline=GetTickCount64()+timeout_ms;job->input_length=length;
    job->input=(char*)allocate(length?length:1);job->output=(char*)allocate(NET_BODY_LIMIT+1);
    job->request_headers=wide_copy(headers,wide_length(headers));
    wchar_t* host=wide_copy(parsed.lpszHostName,parsed.dwHostNameLength);
    size_t path_length=parsed.dwUrlPathLength+parsed.dwExtraInfoLength;
    wchar_t* path=(wchar_t*)allocate((path_length+2)*sizeof(wchar_t));
    if(!job->input||!job->output||!job->request_headers||!host||!path){*error="out of memory";goto failed;}
    copy_bytes(job->input,body,length);size_t offset=parsed.dwUrlPathLength?0:1;if(offset)path[0]=L'/';
    copy_bytes(path+offset,parsed.lpszUrlPath,parsed.dwUrlPathLength*sizeof(wchar_t));copy_bytes(path+offset+parsed.dwUrlPathLength,parsed.lpszExtraInfo,parsed.dwExtraInfoLength*sizeof(wchar_t));path_length+=offset;
    for(size_t i=0;i<path_length;i++)if(path[i]==L'#'){path[i]=0;break;}
    job->session=WinHttpOpen(L"Catfood/0.58",WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,WINHTTP_NO_PROXY_NAME,WINHTTP_NO_PROXY_BYPASS,WINHTTP_FLAG_ASYNC);
    if(!job->session){*error=http_error(GetLastError());goto failed;}
    if(!WinHttpSetTimeouts(job->session,(int)timeout_ms,(int)timeout_ms,(int)timeout_ms,(int)timeout_ms)){*error=http_error(GetLastError());goto failed;}
    job->connection=WinHttpConnect(job->session,host,parsed.nPort,0);
    if(!job->connection){*error=http_error(GetLastError());goto failed;}
    job->request=WinHttpOpenRequest(job->connection,method,path,NULL,WINHTTP_NO_REFERER,WINHTTP_DEFAULT_ACCEPT_TYPES,parsed.nScheme==INTERNET_SCHEME_HTTPS?WINHTTP_FLAG_SECURE:0);
    if(!job->request){*error=http_error(GetLastError());goto failed;}
    DWORD disabled=WINHTTP_DISABLE_REDIRECTS|WINHTTP_DISABLE_COOKIES|WINHTTP_DISABLE_AUTHENTICATION;
    DWORD autologon=WINHTTP_AUTOLOGON_SECURITY_LEVEL_HIGH;
    DWORD decompression=WINHTTP_DECOMPRESSION_FLAG_GZIP|WINHTTP_DECOMPRESSION_FLAG_DEFLATE;
    DWORD_PTR context=(DWORD_PTR)job;
    if(!WinHttpSetOption(job->request,WINHTTP_OPTION_DISABLE_FEATURE,&disabled,sizeof(disabled))||!WinHttpSetOption(job->request,WINHTTP_OPTION_AUTOLOGON_POLICY,&autologon,sizeof(autologon))||!WinHttpSetOption(job->request,WINHTTP_OPTION_DECOMPRESSION,&decompression,sizeof(decompression))||!WinHttpSetOption(job->request,WINHTTP_OPTION_CONTEXT_VALUE,&context,sizeof(context))){*error=http_error(GetLastError());goto failed;}
    InterlockedIncrement(&job->refs);
    if(WinHttpSetStatusCallback(job->request,http_notice,WINHTTP_CALLBACK_FLAG_ALL_COMPLETIONS|WINHTTP_CALLBACK_FLAG_HANDLES,0)==WINHTTP_INVALID_STATUS_CALLBACK){job_release(job);*error=http_error(GetLastError());goto failed;}
    job->phase=1;
    if(!WinHttpSendRequest(job->request,job->request_headers,(DWORD)-1,length?job->input:WINHTTP_NO_REQUEST_DATA,(DWORD)length,(DWORD)length,(DWORD_PTR)job)&&GetLastError()!=ERROR_IO_PENDING){*error=http_error(GetLastError());goto failed;}
    discard(host);discard(path);return job->id;
failed:
    discard(host);discard(path);net_job_drop(state,job->id);return 0;
}
static int poll_http(net_job* job,const char** error){
    if(job->finished){*error=job->error;return job->error?-1:1;}
    if(GetTickCount64()>=job->deadline){job->error="timeout";goto failed;}
    LONG notice=InterlockedExchange(&job->notice,0);if(!notice)return 0;
    if(notice==WINHTTP_CALLBACK_STATUS_REQUEST_ERROR){job->error=http_error(job->failure);goto failed;}
    if(notice==WINHTTP_CALLBACK_STATUS_SENDREQUEST_COMPLETE){
        job->phase=2;if(!WinHttpReceiveResponse(job->request,NULL)&&GetLastError()!=ERROR_IO_PENDING){job->error=http_error(GetLastError());goto failed;}return 0;
    }
    if(notice==WINHTTP_CALLBACK_STATUS_HEADERS_AVAILABLE){
        DWORD bytes=sizeof(job->status);
        if(!WinHttpQueryHeaders(job->request,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,NULL,&job->status,&bytes,NULL)){job->error=http_error(GetLastError());goto failed;}
        bytes=0;WinHttpQueryHeaders(job->request,WINHTTP_QUERY_RAW_HEADERS_CRLF,NULL,NULL,&bytes,NULL);
        if(GetLastError()!=ERROR_INSUFFICIENT_BUFFER||bytes>NET_HEADER_LIMIT*sizeof(wchar_t)){job->error="response headers too large";goto failed;}
        job->raw_headers=(wchar_t*)allocate(bytes+sizeof(wchar_t));if(!job->raw_headers){job->error="out of memory";goto failed;}
        if(!WinHttpQueryHeaders(job->request,WINHTTP_QUERY_RAW_HEADERS_CRLF,NULL,job->raw_headers,&bytes,NULL)){job->error=http_error(GetLastError());goto failed;}
        bytes=sizeof(job->status_text);if(!WinHttpQueryHeaders(job->request,WINHTTP_QUERY_STATUS_TEXT,NULL,job->status_text,&bytes,NULL))job->status_text[0]=0;
    }else if(notice==WINHTTP_CALLBACK_STATUS_READ_COMPLETE){
        job->length+=job->received;
        if(job->length>NET_BODY_LIMIT){job->error="response body too large";goto failed;}
        if(!job->received){job->finished=1;close_http(job);return 1;}
    }else{job->error="invalid HTTP completion";goto failed;}
    job->phase=3;
    DWORD amount=(DWORD)(NET_BODY_LIMIT+1-job->length);if(amount>16384)amount=16384;
    if(!WinHttpReadData(job->request,job->output+job->length,amount,NULL)&&GetLastError()!=ERROR_IO_PENDING){job->error=http_error(GetLastError());goto failed;}
    return 0;
failed:
    job->finished=1;close_http(job);*error=job->error;return -1;
}
unsigned net_socket_new(net_state* state,int udp,int family,const char** error){
    for(int i=0;i<NET_SOCKET_LIMIT;i++)if(!state->sockets[i].id){
        net_socket* value=&state->sockets[i];value->fd=INVALID_SOCKET;value->id=next_id(state);value->udp=udp;value->family=family;value->timeout=5000;value->bound=value->connected=value->listening=0;value->read_owner=value->write_owner=0;value->buffered=value->offset=0;
        return value->id;
    }
    *error="socket limit reached";return 0;
}
static int create_socket(net_socket* value,int family,const char** error){
    if(value->fd!=INVALID_SOCKET)return 1;
    SOCKET fd=socket(family,value->udp?SOCK_DGRAM:SOCK_STREAM,value->udp?IPPROTO_UDP:IPPROTO_TCP);
    if(fd==INVALID_SOCKET){*error=socket_error(WSAGetLastError());return 0;}
    u_long nonblocking=1;
    if(ioctlsocket(fd,FIONBIO,&nonblocking)){*error=socket_error(WSAGetLastError());closesocket(fd);return 0;}
    value->fd=fd;value->family=family;return 1;
}
int net_socket_timeout(net_state* state,unsigned id,int milliseconds,const char** error){
    net_socket* value=find_socket(state,id);if(!value){*error="closed";return -1;}
    if(milliseconds>=0)value->timeout=milliseconds;return value->timeout;
}
int net_socket_claim(net_state* state,unsigned id,unsigned owner,int writing,const char** error){
    net_socket* value=find_socket(state,id);if(!value){*error="closed";return 0;}
    if((writing!=1&&value->read_owner)||(writing!=0&&value->write_owner)){*error="operation in progress";return 0;}
    if(writing!=1)value->read_owner=owner;if(writing!=0)value->write_owner=owner;return 1;
}
void net_socket_unclaim(net_state* state,unsigned id,unsigned owner,int writing){
    net_socket* value=find_socket(state,id);if(!value)return;
    if(writing!=1&&value->read_owner==owner)value->read_owner=0;if(writing!=0&&value->write_owner==owner)value->write_owner=0;
}
static void CALLBACK lookup_complete(DWORD error,DWORD bytes,OVERLAPPED* overlapped){
    (void)bytes;net_job* job=CONTAINING_RECORD(overlapped,net_job,lookup);job->failure=error;InterlockedExchange(&job->notice,1);job_release(job);
}
unsigned net_resolve_begin(net_state* state,unsigned owner,unsigned socket_id,const wchar_t* host,unsigned port,int binding,const char** error){
    net_socket* value=find_socket(state,socket_id);if(!value){*error="closed";return 0;}
    if(binding==0&&!value->udp&&value->connected){*error="already connected";return 0;}
    net_job* job=new_job(state,owner,error);if(!job)return 0;
    job->dns=1;job->socket_id=socket_id;job->binding=binding;job->deadline=GetTickCount64()+value->timeout;
    job->host=wide_copy(host,wide_length(host));if(!job->host){*error="out of memory";net_job_drop(state,job->id);return 0;}
    wchar_t reverse[8];int count=0;do{reverse[count++]=(wchar_t)(L'0'+port%10);port/=10;}while(port);for(int i=0;i<count;i++)job->service[i]=reverse[count-i-1];
    job->hints.ai_family=value->family;job->hints.ai_socktype=value->udp?SOCK_DGRAM:SOCK_STREAM;job->hints.ai_protocol=value->udp?IPPROTO_UDP:IPPROTO_TCP;job->hints.ai_flags=binding==1?AI_PASSIVE:0;
    const wchar_t* node=host[0]==L'*'&&!host[1]?NULL:job->host;
    InterlockedIncrement(&job->refs);
    int result=GetAddrInfoExW(node,job->service,NS_DNS,NULL,&job->hints,&job->addresses,NULL,&job->lookup,lookup_complete,&job->lookup_handle);
    if(result!=WSA_IO_PENDING)lookup_complete((DWORD)result,0,&job->lookup);
    return job->id;
}
static int poll_lookup(net_job* job,const char** error){
    net_socket* value=find_socket(job->state,job->socket_id);if(!value){*error="closed";return -1;}
    if(GetTickCount64()>job->deadline){*error="timeout";return -1;}
    if(!job->phase){
        if(!InterlockedCompareExchange(&job->notice,0,0)){if(GetTickCount64()>=job->deadline){*error="timeout";return -1;}return 0;}
        job->lookup_handle=NULL;
        if(job->failure){*error=socket_error((int)job->failure);return -1;}
        job->next_address=job->addresses;job->phase=1;
    }
    for(;;){
        if(job->phase==2){
            fd_set writable,failed;FD_ZERO(&writable);FD_ZERO(&failed);FD_SET(value->fd,&writable);FD_SET(value->fd,&failed);struct timeval zero={0};
            int ready=select(0,NULL,&writable,&failed,&zero);
            if(ready==0){if(GetTickCount64()>=job->deadline){closesocket(value->fd);value->fd=INVALID_SOCKET;*error="timeout";return -1;}return 0;}
            int code=0,bytes=sizeof(code);
            if(ready<0||getsockopt(value->fd,SOL_SOCKET,SO_ERROR,(char*)&code,&bytes)){code=WSAGetLastError();}
            if(!code){value->connected=1;return 1;}
            closesocket(value->fd);value->fd=INVALID_SOCKET;
            if(value->bound||!job->next_address){*error=socket_error(code);return -1;}job->phase=1;
        }
        ADDRINFOEXW* address=job->next_address;
        if(!address){*error="host not found";return -1;}
        job->next_address=address->ai_next;
        if(job->binding==2){
            job->output=(char*)allocate(INET6_ADDRSTRLEN);if(!job->output){*error="out of memory";return -1;}
            void* ip=address->ai_family==AF_INET?(void*)&((SOCKADDR_IN*)address->ai_addr)->sin_addr:(void*)&((SOCKADDR_IN6*)address->ai_addr)->sin6_addr;
            if(!InetNtopA(address->ai_family,ip,job->output,INET6_ADDRSTRLEN)){*error="invalid resolved address";return -1;}
            job->length=0;while(job->output[job->length])job->length++;return 1;
        }
        if(!create_socket(value,address->ai_family,error))return -1;
        int result=job->binding==1?bind(value->fd,address->ai_addr,(int)address->ai_addrlen):connect(value->fd,address->ai_addr,(int)address->ai_addrlen);
        if(!result){if(job->binding==1)value->bound=1;else value->connected=1;return 1;}
        int code=WSAGetLastError();
        if(job->binding==0&&!value->udp&&(code==WSAEWOULDBLOCK||code==WSAEINPROGRESS||code==WSAEALREADY)){job->phase=2;continue;}
        if(job->binding==1||value->bound){*error=socket_error(code);return -1;}
        closesocket(value->fd);value->fd=INVALID_SOCKET;
        if(!job->next_address){*error=socket_error(code);return -1;}
    }
}
int net_job_poll(net_state* state,unsigned id,net_response* response,const char** error){
    net_job* job=find_job(state,id);if(!job){*error="cancelled";return -1;}
    int done=job->dns?poll_lookup(job,error):poll_http(job,error);
    if(done>0&&response){response->status=job->status;response->status_text=job->status_text;response->headers=job->raw_headers;response->body=job->output;response->length=job->length;}
    return done;
}
int net_socket_send(net_state* state,unsigned id,const char* data,int length,const char* ip,unsigned port,const char** error){
    net_socket* value=find_socket(state,id);if(!value){*error="closed";return -1;}
    if(!create_socket(value,value->family,error))return -1;
    int result;
    if(ip){
        SOCKADDR_STORAGE address={0};int size;
        if(value->family==AF_INET){SOCKADDR_IN* addr=(SOCKADDR_IN*)&address;addr->sin_family=AF_INET;addr->sin_port=htons((u_short)port);if(InetPtonA(AF_INET,ip,&addr->sin_addr)!=1){*error="invalid IP address";return -1;}size=sizeof(*addr);}
        else{SOCKADDR_IN6* addr=(SOCKADDR_IN6*)&address;addr->sin6_family=AF_INET6;addr->sin6_port=htons((u_short)port);if(InetPtonA(AF_INET6,ip,&addr->sin6_addr)!=1){*error="invalid IP address";return -1;}size=sizeof(*addr);}
        result=sendto(value->fd,data,length,0,(SOCKADDR*)&address,size);
    }else result=send(value->fd,data,length,0);
    if(result==SOCKET_ERROR){int code=WSAGetLastError();if(code==WSAEWOULDBLOCK)return NET_AGAIN;*error=socket_error(code);return -1;}return result;
}
static int peer_address(SOCKADDR_STORAGE* address,char* ip,unsigned* port,int* family){
    if(address->ss_family==AF_INET){SOCKADDR_IN* value=(SOCKADDR_IN*)address;if(!InetNtopA(AF_INET,&value->sin_addr,ip,INET6_ADDRSTRLEN))return 0;*port=ntohs(value->sin_port);}
    else if(address->ss_family==AF_INET6){SOCKADDR_IN6* value=(SOCKADDR_IN6*)address;if(!InetNtopA(AF_INET6,&value->sin6_addr,ip,INET6_ADDRSTRLEN))return 0;*port=ntohs(value->sin6_port);}
    else return 0;if(family)*family=address->ss_family;return 1;
}
int net_socket_read(net_state* state,unsigned id,char* data,int capacity,int line,int* complete,char* peer,unsigned* port,const char** error){
    net_socket* value=find_socket(state,id);if(!value){*error="closed";return -1;}*complete=0;
    if(value->fd==INVALID_SOCKET){*error="not connected";return -1;}
    if(value->udp){
        SOCKADDR_STORAGE address;int size=sizeof(address);int result=recvfrom(value->fd,data,capacity,0,(SOCKADDR*)&address,&size);
        if(result==SOCKET_ERROR){int code=WSAGetLastError();if(code==WSAEWOULDBLOCK)return NET_AGAIN;if(code==WSAEMSGSIZE)result=capacity;else{*error=socket_error(code);return -1;}}
        if(!peer_address(&address,peer,port,NULL)){*error="invalid peer address";return -1;}*complete=1;return result;
    }
    if(!capacity){*complete=1;return 0;}
    if(!value->buffered){
        value->offset=0;int amount=line?(int)sizeof(value->buffer):capacity;if(amount>(int)sizeof(value->buffer))amount=sizeof(value->buffer);
        int result=recv(value->fd,value->buffer,amount,0);
        if(!result){*error="closed";return -1;}
        if(result==SOCKET_ERROR){int code=WSAGetLastError();if(code==WSAEWOULDBLOCK)return NET_AGAIN;*error=socket_error(code);return -1;}value->buffered=(unsigned)result;
    }
    unsigned count=value->buffered;if(count>(unsigned)capacity)count=(unsigned)capacity;
    for(unsigned i=0;line&&i<count;i++)if(value->buffer[value->offset+i]=='\n'){copy_bytes(data,value->buffer+value->offset,i);value->offset+=i+1;value->buffered-=i+1;*complete=1;return (int)i;}
    copy_bytes(data,value->buffer+value->offset,count);value->offset+=count;value->buffered-=count;return (int)count;
}
int net_socket_listen(net_state* state,unsigned id,int backlog,const char** error){
    net_socket* value=find_socket(state,id);if(!value){*error="closed";return 0;}
    if(value->udp||!value->bound||value->fd==INVALID_SOCKET){*error="bind a TCP socket first";return 0;}
    if(listen(value->fd,backlog)){*error=socket_error(WSAGetLastError());return 0;}value->listening=1;return 1;
}
unsigned net_socket_accept(net_state* state,unsigned id,const char** error){
    net_socket* value=find_socket(state,id);if(!value||!value->listening){*error=value?"not listening":"closed";return 0;}
    SOCKET fd=accept(value->fd,NULL,NULL);if(fd==INVALID_SOCKET){int code=WSAGetLastError();*error=code==WSAEWOULDBLOCK?"again":socket_error(code);return 0;}
    unsigned child=net_socket_new(state,0,value->family,error);if(!child){closesocket(fd);return 0;}
    net_socket* accepted=find_socket(state,child);accepted->fd=fd;accepted->timeout=value->timeout;accepted->connected=accepted->bound=1;return child;
}
int net_socket_name(net_state* state,unsigned id,int peer,char* ip,unsigned* port,int* family,const char** error){
    net_socket* value=find_socket(state,id);if(!value){*error="closed";return 0;}if(value->fd==INVALID_SOCKET){*error="not connected";return 0;}
    SOCKADDR_STORAGE address;int size=sizeof(address);
    int result=peer?getpeername(value->fd,(SOCKADDR*)&address,&size):getsockname(value->fd,(SOCKADDR*)&address,&size);
    if(result||!peer_address(&address,ip,port,family)){*error=result?socket_error(WSAGetLastError()):"invalid socket address";return 0;}return 1;
}
int net_socket_shutdown(net_state* state,unsigned id,int direction,const char** error){net_socket* value=find_socket(state,id);if(!value){*error="closed";return 0;}if(value->fd==INVALID_SOCKET){*error="not connected";return 0;}if(shutdown(value->fd,direction)){*error=socket_error(WSAGetLastError());return 0;}return 1;}
int net_socket_ready(net_state* state,unsigned id,int writing,const char** error){
    net_socket* value=find_socket(state,id);if(!value){*error="closed";return -1;}if(!writing&&value->buffered)return 1;if(value->fd==INVALID_SOCKET)return 0;
    fd_set set;FD_ZERO(&set);FD_SET(value->fd,&set);struct timeval zero={0};int result=select(0,writing?NULL:&set,writing?&set:NULL,NULL,&zero);if(result<0){*error=socket_error(WSAGetLastError());return -1;}return result?1:0;
}
