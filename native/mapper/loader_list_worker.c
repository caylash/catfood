/* Position-independent worker: no imports, CRT, heap, waits or payload calls. */
#include "loader_list_shared.h"

typedef struct {
    ULONG64 address;
    ULONG64 before;
    ULONG64 after;
} list_change;

#define READ(address, output)                                                                      \
    (r->read((HANDLE)(LONG_PTR) - 1, (LPCVOID)(ULONG_PTR)(address), &(output), sizeof(output),     \
             &copied) &&                                                                           \
     copied == sizeof(output))
#define WRITE(address, value)                                                                      \
    (r->write((HANDLE)(LONG_PTR) - 1, (LPVOID)(ULONG_PTR)(address), &(value), sizeof(value),       \
              &copied) &&                                                                          \
     copied == sizeof(value))
#define PLAN(address_, value_)                                                                     \
    do {                                                                                           \
        plan[count].address = (address_);                                                          \
        plan[count].after = (value_);                                                              \
        ++count;                                                                                   \
    } while (0)

__declspec(noinline) DWORD WINAPI loader_list_worker(loader_list_request* r) {
    ULONG disposition = 0;
    ULONG_PTR cookie = 0;
    SIZE_T copied;
    ULONG64 ldr;
    ULONG64 heads[2];
    ULONG64 first[2];
    ULONG64 back[2];
    ULONG64 next[2];
    ULONG64 prev[2];
    ULONG64 ddag;
    list_change plan[9];
    DWORD count = 0;
    DWORD result = LIST_UNCHANGED;
    r->result = LIST_UNKNOWN;
    if (r->lock(2, &disposition, &cookie) < 0 || disposition != 1) {
        r->result = LIST_BUSY;
        return LIST_BUSY;
    }
    if (!r->entry || !READ(r->peb + 0x18, ldr) || !ldr)
        goto done;
    heads[0] = ldr + 0x10;
    heads[1] = ldr + 0x20;
    if (r->operation == LIST_ATTACH) {
        for (DWORD i = 0; i < 2; ++i) {
            if (!READ(heads[i], first[i]) || !first[i] || !READ(first[i] + 8, back[i]) ||
                back[i] != heads[i])
                goto done;
        }
        if (first[0] == heads[0] || !READ(first[0] + 0x98, ddag) || !ddag)
            goto done;
        PLAN(r->entry + 0x98, ddag);
        for (DWORD i = 0; i < 2; ++i) {
            ULONG64 link = r->entry + i * 0x10;
            PLAN(link, first[i]);
            PLAN(link + 8, heads[i]);
        }
        for (DWORD i = 0; i < 2; ++i) {
            ULONG64 link = r->entry + i * 0x10;
            PLAN(first[i] + 8, link);
            PLAN(heads[i], link);
        }
    } else if (r->operation == LIST_DETACH) {
        for (DWORD i = 0; i < 2; ++i) {
            ULONG64 link = r->entry + i * 0x10;
            if (!READ(link, next[i]) || !READ(link + 8, prev[i]) || !next[i] || !prev[i])
                goto done;
            ULONG64 check_next;
            ULONG64 check_prev;
            if (!READ(next[i] + 8, check_next) || !READ(prev[i], check_prev) ||
                check_next != link || check_prev != link)
                goto done;
            PLAN(prev[i], next[i]);
            PLAN(next[i] + 8, prev[i]);
        }
    } else
        goto done;
    /* Validate and snapshot every destination before the first mutation. */
    for (DWORD i = 0; i < count; ++i)
        if (!READ(plan[i].address, plan[i].before))
            goto done;
    for (DWORD i = 0; i < count; ++i) {
        if (!WRITE(plan[i].address, plan[i].after)) {
            result = LIST_ROLLED_BACK;
            /* Include the failed write: an API failure may still copy a prefix. */
            for (DWORD j = i + 1; j > 0; --j)
                if (!WRITE(plan[j - 1].address, plan[j - 1].before))
                    result = LIST_UNKNOWN;
            goto done;
        }
    }
    result = LIST_COMMITTED;
done:
    if (r->unlock(0, cookie) < 0)
        result = LIST_UNKNOWN;
    r->result = result;
    return result;
}
