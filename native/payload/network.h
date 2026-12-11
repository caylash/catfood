#ifndef CATFOOD_NETWORK_H
#define CATFOOD_NETWORK_H
#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <stdint.h>

#define NET_BODY_LIMIT (1024u*1024u)
#define NET_HEADER_LIMIT (32u*1024u)
#define NET_JOB_LIMIT 8
#define NET_SOCKET_LIMIT 8
#define NET_AGAIN (-2)

typedef struct net_state net_state;
typedef struct net_job net_job;
typedef struct net_response {
    unsigned status;
    const wchar_t* status_text;
    const wchar_t* headers;
    const char* body;
    size_t length;
} net_response;

net_state* net_create(void);
void net_abort(net_state* state);
void net_release(net_state* state);
void net_cancel_task(net_state* state,unsigned owner);
unsigned net_http_begin(net_state* state,unsigned owner,const wchar_t* url,const wchar_t* method,const wchar_t* headers,const char* body,size_t length,unsigned timeout_ms,const char** error);
unsigned net_resolve_begin(net_state* state,unsigned owner,unsigned socket_id,const wchar_t* host,unsigned port,int binding,const char** error);
/* Poll returns 0 pending, 1 complete, -1 failed. Results stay owned until net_job_drop. */
int net_job_poll(net_state* state,unsigned id,net_response* response,const char** error);
void net_job_drop(net_state* state,unsigned id);

unsigned net_socket_new(net_state* state,int udp,int family,const char** error);
void net_socket_close(net_state* state,unsigned id);
int net_socket_timeout(net_state* state,unsigned id,int milliseconds,const char** error);
int net_socket_claim(net_state* state,unsigned id,unsigned owner,int writing,const char** error);
void net_socket_unclaim(net_state* state,unsigned id,unsigned owner,int writing);
int net_socket_send(net_state* state,unsigned id,const char* data,int length,const char* ip,unsigned port,const char** error);
int net_socket_read(net_state* state,unsigned id,char* data,int capacity,int line,int* complete,char* peer,unsigned* port,const char** error);
int net_socket_listen(net_state* state,unsigned id,int backlog,const char** error);
unsigned net_socket_accept(net_state* state,unsigned id,const char** error);
int net_socket_name(net_state* state,unsigned id,int peer,char* ip,unsigned* port,int* family,const char** error);
int net_socket_shutdown(net_state* state,unsigned id,int direction,const char** error);
int net_socket_ready(net_state* state,unsigned id,int writing,const char** error);
#endif
