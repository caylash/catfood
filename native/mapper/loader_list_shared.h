#ifndef CATFOOD_LOADER_LIST_SHARED_H
#define CATFOOD_LOADER_LIST_SHARED_H
#include <windows.h>

enum { LIST_ATTACH = 1, LIST_DETACH = 2 };

enum {
    LIST_UNCHANGED = 0,
    LIST_COMMITTED = 1,
    LIST_ROLLED_BACK = 2,
    LIST_UNKNOWN = 3,
    LIST_BUSY = 4
};

typedef LONG(NTAPI* list_lock_fn)(ULONG, ULONG*, ULONG_PTR*);
typedef LONG(NTAPI* list_unlock_fn)(ULONG, ULONG_PTR);
typedef BOOL(WINAPI* list_read_fn)(HANDLE, LPCVOID, LPVOID, SIZE_T, SIZE_T*);
typedef BOOL(WINAPI* list_write_fn)(HANDLE, LPVOID, LPCVOID, SIZE_T, SIZE_T*);

typedef struct {
    list_lock_fn lock;
    list_unlock_fn unlock;
    list_read_fn read;
    list_write_fn write;
    ULONG64 peb;
    ULONG64 entry;
    DWORD operation;
    DWORD result;
} loader_list_request;
#endif
