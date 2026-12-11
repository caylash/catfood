/* Prior-project portions: CC0-1.0; see licenses/CC0-1.0.txt. */
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <winternl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#include "pe_checked.h"
#include "loader_list_shared.h"
#include "loader_list_worker_bytes.h"
#include "catfood_mapper.h"

static unsigned long g_mapper_error;
static int g_remote_pending;

#define MAPPER_REMOTE_WAIT_MS 10000UL
#define MAPPER_SET_FIRST_ERROR(code)                                                               \
    do {                                                                                           \
        if (!g_mapper_error)                                                                       \
            g_mapper_error = (code);                                                               \
    } while (0)

/* The CRT reads beyond BaseDllName; retain the complete x64 layout through DdagNode. */
typedef struct mapper_loader_entry {
    LIST_ENTRY InLoadOrderLinks;           /* 0x00 */
    LIST_ENTRY InMemoryOrderLinks;         /* 0x10 */
    LIST_ENTRY InInitializationOrderLinks; /* 0x20 */
    PVOID DllBase;                         /* 0x30 */
    PVOID EntryPoint;                      /* 0x38 */
    ULONG SizeOfImage;                     /* 0x40 */
    UNICODE_STRING FullDllName;            /* 0x48 */
    UNICODE_STRING BaseDllName;            /* 0x58 */
    ULONG Flags;                           /* 0x68 */
    USHORT ObsoleteLoadCount;              /* 0x6c */
    USHORT TlsIndex;                       /* 0x6e */
    LIST_ENTRY HashLinks;                  /* 0x70 */
    ULONG TimeDateStamp;                   /* 0x80 */
    ULONG Reserved84;                      /* 0x84 */
    PVOID EntryPointActivationContext;     /* 0x88 */
    PVOID Lock;                            /* 0x90 */
    PVOID DdagNode;                        /* 0x98 */
} MAPPER_LOADER_ENTRY;

typedef NTSTATUS(NTAPI* nt_query_information_fn)(HANDLE, PROCESSINFOCLASS, PVOID, ULONG, PULONG);

static ULONG64 remote_peb(HANDLE process) {
    HMODULE ntdll = GetModuleHandleW(L"ntdll.dll");
    nt_query_information_fn query =
        (nt_query_information_fn)GetProcAddress(ntdll, "NtQueryInformationProcess");
    PROCESS_BASIC_INFORMATION info;
    ULONG returned = 0;
    if (query == NULL)
        return 0;
    if (query(process, ProcessBasicInformation, &info, sizeof(info), &returned) != 0)
        return 0;
    return (ULONG64)info.PebBaseAddress;
}

static ULONG64 remote_module_base(HANDLE process, ULONG64 peb, const wchar_t* base_name) {
    ULONG64 ldr = 0;
    ULONG64 head;
    ULONG64 current;
    if (peb == 0)
        return 0;
    if (!ReadProcessMemory(process, (LPCVOID)(peb + 0x18), &ldr, sizeof(ldr), NULL) || ldr == 0)
        return 0;
    head = ldr + 0x10;
    if (!ReadProcessMemory(process, (LPCVOID)head, &current, sizeof(current), NULL))
        return 0;
    for (int guard = 0; guard < 4096 && current != 0 && current != head; ++guard) {
        MAPPER_LOADER_ENTRY entry;
        if (!ReadProcessMemory(process, (LPCVOID)current, &entry, sizeof(entry), NULL))
            break;
        if (entry.BaseDllName.Length > 0 && entry.BaseDllName.Buffer != NULL) {
            wchar_t name[128];
            ULONG bytes = entry.BaseDllName.Length < (ULONG)sizeof(name) - 2
                              ? entry.BaseDllName.Length
                              : (ULONG)sizeof(name) - 2;
            if (ReadProcessMemory(process, entry.BaseDllName.Buffer, name, bytes, NULL)) {
                name[bytes / sizeof(wchar_t)] = 0;
                if (_wcsicmp(name, base_name) == 0)
                    return (ULONG64)entry.DllBase;
            }
        }
        current = (ULONG64)entry.InLoadOrderLinks.Flink;
    }
    return 0;
}

static ULONG64 remote_load(HANDLE process, const char* dll);
static ULONG64 remote_export_impl(HANDLE process, ULONG64 module_base, ULONG64 peb,
                                  const char* function, int depth);

static ULONG64 remote_export(HANDLE process, ULONG64 module_base, ULONG64 peb,
                             const char* function) {
    return remote_export_impl(process, module_base, peb, function, 0);
}

/* Bound forwarder recursion to avoid stack overflow. */
static ULONG64 remote_export_impl(HANDLE process, ULONG64 module_base, ULONG64 peb,
                                  const char* function, int depth) {
    if (depth > 8)
        return 0;
    IMAGE_DOS_HEADER dos_header;
    IMAGE_NT_HEADERS64 nt_headers;
    IMAGE_DATA_DIRECTORY directory;
    IMAGE_EXPORT_DIRECTORY exports;
    DWORD* names;
    WORD* ordinals;
    DWORD* functions;
    if (module_base == 0 || function == NULL)
        return 0;
    int by_ordinal = function[0] == '#';
    DWORD requested_ordinal = 0;
    if (by_ordinal) {
        if (!function[1])
            return 0;
        for (const char* p = function + 1; *p; p++) {
            if (*p < '0' || *p > '9')
                return 0;
            requested_ordinal = requested_ordinal * 10 + (DWORD)(*p - '0');
            if (requested_ordinal > 65535)
                return 0;
        }
    }
    if (!ReadProcessMemory(process, (LPCVOID)module_base, &dos_header, sizeof(dos_header), NULL)) {
        return 0;
    }
    if (dos_header.e_magic != IMAGE_DOS_SIGNATURE || dos_header.e_lfanew < 0 ||
        dos_header.e_lfanew > 1048576 || module_base > ~(ULONG64)0 - (ULONG64)dos_header.e_lfanew)
        return 0;
    if (!ReadProcessMemory(process, (LPCVOID)(module_base + dos_header.e_lfanew), &nt_headers,
                           sizeof(nt_headers), NULL)) {
        return 0;
    }
    if (nt_headers.Signature != IMAGE_NT_SIGNATURE ||
        nt_headers.OptionalHeader.Magic != IMAGE_NT_OPTIONAL_HDR64_MAGIC ||
        nt_headers.OptionalHeader.NumberOfRvaAndSizes <= IMAGE_DIRECTORY_ENTRY_EXPORT ||
        !nt_headers.OptionalHeader.SizeOfImage ||
        module_base > ~(ULONG64)0 - nt_headers.OptionalHeader.SizeOfImage)
        return 0;
    directory = nt_headers.OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_EXPORT];
    if (directory.VirtualAddress == 0 || directory.Size < sizeof(exports) ||
        directory.VirtualAddress >= nt_headers.OptionalHeader.SizeOfImage ||
        directory.Size > nt_headers.OptionalHeader.SizeOfImage - directory.VirtualAddress) {
        return 0;
    }
    if (!ReadProcessMemory(process, (LPCVOID)(module_base + directory.VirtualAddress), &exports,
                           sizeof(exports), NULL)) {
        return 0;
    }
    if (!exports.NumberOfFunctions || exports.NumberOfFunctions > 1048576 ||
        !exports.AddressOfFunctions ||
        exports.AddressOfFunctions >= nt_headers.OptionalHeader.SizeOfImage ||
        exports.NumberOfFunctions >
            (nt_headers.OptionalHeader.SizeOfImage - exports.AddressOfFunctions) / sizeof(DWORD))
        return 0;
    if (!by_ordinal &&
        (!exports.NumberOfNames || exports.NumberOfNames > 1048576 || !exports.AddressOfNames ||
         exports.AddressOfNames >= nt_headers.OptionalHeader.SizeOfImage ||
         exports.NumberOfNames >
             (nt_headers.OptionalHeader.SizeOfImage - exports.AddressOfNames) / sizeof(DWORD) ||
         !exports.AddressOfNameOrdinals ||
         exports.AddressOfNameOrdinals >= nt_headers.OptionalHeader.SizeOfImage ||
         exports.NumberOfNames >
             (nt_headers.OptionalHeader.SizeOfImage - exports.AddressOfNameOrdinals) /
                 sizeof(WORD)))
        return 0;
    if (by_ordinal && (requested_ordinal < exports.Base ||
                       requested_ordinal - exports.Base >= exports.NumberOfFunctions))
        return 0;
    names = by_ordinal ? NULL : (DWORD*)malloc(exports.NumberOfNames * sizeof(DWORD));
    ordinals = by_ordinal ? NULL : (WORD*)malloc(exports.NumberOfNames * sizeof(WORD));
    functions = (DWORD*)malloc(exports.NumberOfFunctions * sizeof(DWORD));
    if (!functions || (!by_ordinal && (!names || !ordinals))) {
        free(names);
        free(ordinals);
        free(functions);
        return 0;
    }
    if ((!by_ordinal &&
         (!ReadProcessMemory(process, (LPCVOID)(module_base + exports.AddressOfNames), names,
                             exports.NumberOfNames * sizeof(DWORD), NULL) ||
          !ReadProcessMemory(process, (LPCVOID)(module_base + exports.AddressOfNameOrdinals),
                             ordinals, exports.NumberOfNames * sizeof(WORD), NULL))) ||
        !ReadProcessMemory(process, (LPCVOID)(module_base + exports.AddressOfFunctions), functions,
                           exports.NumberOfFunctions * sizeof(DWORD), NULL)) {
        free(names);
        free(ordinals);
        free(functions);
        return 0;
    }
    for (DWORD i = 0; i < (by_ordinal ? 1 : exports.NumberOfNames); ++i) {
        char target[128] = {0};
        SIZE_T available;
        if (!by_ordinal) {
            if (!names[i] || names[i] >= nt_headers.OptionalHeader.SizeOfImage)
                continue;
            available = nt_headers.OptionalHeader.SizeOfImage - names[i];
            if (available > sizeof(target))
                available = sizeof(target);
            if (!ReadProcessMemory(process, (LPCVOID)(module_base + names[i]), target, available,
                                   NULL) ||
                !memchr(target, 0, available))
                continue;
        }
        if (by_ordinal || strcmp(target, function) == 0) {
            DWORD index = by_ordinal ? requested_ordinal - exports.Base : ordinals[i];
            if (index >= exports.NumberOfFunctions) {
                free(names);
                free(ordinals);
                free(functions);
                return 0;
            }
            DWORD rva = functions[index];
            ULONG64 result;
            if (!rva || rva >= nt_headers.OptionalHeader.SizeOfImage) {
                free(names);
                free(ordinals);
                free(functions);
                return 0;
            }
            if (rva >= directory.VirtualAddress &&
                rva < directory.VirtualAddress + directory.Size) {
                /* Forwarder: "<Dll>.<Function>". */
                char forwarder[128];
                char dll_name[128];
                wchar_t wide_dll[128];
                char* dot;
                size_t length;
                ULONG64 forward_base;
                int j;

                available = directory.VirtualAddress + directory.Size - rva;
                if (available > sizeof(forwarder))
                    available = sizeof(forwarder);
                if (!ReadProcessMemory(process, (LPCVOID)(module_base + rva), forwarder, available,
                                       NULL) ||
                    !memchr(forwarder, 0, available)) {
                    free(names);
                    free(ordinals);
                    free(functions);
                    return 0;
                }
                dot = strchr(forwarder, '.');
                free(names);
                free(ordinals);
                free(functions);
                if (dot == NULL) {
                    return 0;
                }

                length = (size_t)(dot - forwarder);
                if (length > sizeof(dll_name) - 5)
                    return 0;
                memcpy(dll_name, forwarder, length);
                dll_name[length] = '\0';
                strcat(dll_name, ".dll");

                for (j = 0; dll_name[j] != '\0' && j < 127; ++j)
                    wide_dll[j] = (wchar_t)(unsigned char)dll_name[j];
                wide_dll[j] = L'\0';
                forward_base = remote_module_base(process, peb, wide_dll);
                if (forward_base == 0)
                    forward_base = remote_load(process, dll_name);
                if (!forward_base)
                    return 0;
                return remote_export_impl(process, forward_base, peb, dot + 1, depth + 1);
            }
            result = module_base + rva;
            free(names);
            free(ordinals);
            free(functions);
            return result;
        }
    }
    free(names);
    free(ordinals);
    free(functions);
    return 0;
}

static ULONG64 g_owned_imports[64];
static unsigned g_owned_import_count;

static ULONG64 remote_system_export(HANDLE process, const char* name) {
    static LONG resolving;
    /* A missing forwarder dependency must not recurse through remote_load. */
    if (InterlockedCompareExchange(&resolving, 1, 0))
        return 0;
    ULONG64 peb = remote_peb(process);
    ULONG64 module = peb ? remote_module_base(process, peb, L"kernel32.dll") : 0;
    ULONG64 address = module ? remote_export(process, module, peb, name) : 0;
    InterlockedExchange(&resolving, 0);
    return address;
}

static ULONG64 remote_load(HANDLE process, const char* dll) {
    ULONG64 load = remote_system_export(process, "LoadLibraryA");
    SIZE_T length = strlen(dll) + 1;
    LPVOID data = NULL;
    LPVOID executable = NULL;
    HANDLE thread = NULL;
    ULONG64 module = 0;
    DWORD protection;
    BYTE code[] = {0x48, 0x83, 0xEC, 0x28, 0x48, 0xB9, 0,    0,    0,    0,   0, 0,
                   0,    0,    0x48, 0xB8, 0,    0,    0,    0,    0,    0,   0, 0,
                   0xFF, 0xD0, 0x48, 0xBA, 0,    0,    0,    0,    0,    0,   0, 0,
                   0x48, 0x89, 0x02, 0x48, 0x83, 0xC4, 0x28, 0x31, 0xC0, 0xC3};
    if (!load || g_owned_import_count >= 64)
        return 0;
    data = VirtualAllocEx(process, NULL, length + 8, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    executable =
        VirtualAllocEx(process, NULL, sizeof(code), MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!data || !executable)
        goto done;
    *(ULONG64*)(code + 6) = (ULONG64)data + 8;
    *(ULONG64*)(code + 16) = load;
    *(ULONG64*)(code + 28) = (ULONG64)data;
    if (!WriteProcessMemory(process, (BYTE*)data + 8, dll, length, NULL) ||
        !WriteProcessMemory(process, executable, code, sizeof(code), NULL) ||
        !VirtualProtectEx(process, executable, sizeof(code), PAGE_EXECUTE_READ, &protection) ||
        !FlushInstructionCache(process, executable, sizeof(code)))
        goto done;
    thread =
        CreateRemoteThread(process, NULL, 0, (LPTHREAD_START_ROUTINE)executable, NULL, 0, NULL);
    if (!thread)
        goto done;
    // Join the load before freeing either its argument or its code page.
    if (WaitForSingleObject(thread, MAPPER_REMOTE_WAIT_MS) != WAIT_OBJECT_0) {
        g_remote_pending = 1;
        MAPPER_SET_FIRST_ERROR(0xc633);
        CloseHandle(thread);
        return 0;
    }
    CloseHandle(thread);
    if (ReadProcessMemory(process, data, &module, sizeof(module), NULL) && module)
        g_owned_imports[g_owned_import_count++] = module;
done:
    if (executable)
        VirtualFreeEx(process, executable, 0, MEM_RELEASE);
    if (data)
        VirtualFreeEx(process, data, 0, MEM_RELEASE);
    return module != 0;
}

static int release_owned_imports(HANDLE process) {
    LPTHREAD_START_ROUTINE release =
        (LPTHREAD_START_ROUTINE)remote_system_export(process, "FreeLibrary");
    if (g_owned_import_count && !release)
        return 0;
    while (g_owned_import_count) {
        ULONG64 module = g_owned_imports[g_owned_import_count - 1];
        DWORD ok = 0;
        HANDLE thread = CreateRemoteThread(process, NULL, 0, release, (LPVOID)module, 0, NULL);
        if (!thread)
            return 0;
        DWORD waited = WaitForSingleObject(thread, MAPPER_REMOTE_WAIT_MS);
        if (waited != WAIT_OBJECT_0) {
            g_remote_pending = 1;
            MAPPER_SET_FIRST_ERROR(0xc634);
        }
        int joined = waited == WAIT_OBJECT_0 && GetExitCodeThread(thread, &ok);
        CloseHandle(thread);
        if (!joined || !ok) {
            g_remote_pending = 1;
            MAPPER_SET_FIRST_ERROR(0xc634);
            return 0;
        }
        g_owned_imports[--g_owned_import_count] = 0;
    }
    return 1;
}

static int apply_relocations(BYTE* buffer, SIZE_T size, IMAGE_NT_HEADERS64* nt_headers,
                             ULONG64 preferred, ULONG64 actual) {
    IMAGE_DATA_DIRECTORY directory =
        nt_headers->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_BASERELOC];
    ULONG64 delta = actual - preferred;
    SIZE_T cursor = 0;
    if (!directory.VirtualAddress && !directory.Size)
        return delta == 0;
    BYTE* blocks =
        mapper_pe_rva(buffer, size, nt_headers, directory.VirtualAddress, directory.Size);
    if (!directory.VirtualAddress || !directory.Size || !blocks)
        return 0;
    while (cursor < directory.Size) {
        if (directory.Size - cursor < sizeof(IMAGE_BASE_RELOCATION))
            return 0;
        IMAGE_BASE_RELOCATION* block = (IMAGE_BASE_RELOCATION*)(blocks + cursor);
        DWORD block_size = block->SizeOfBlock;
        DWORD page = block->VirtualAddress;
        if (block_size < sizeof(*block) || block_size > directory.Size - cursor ||
            (block_size - sizeof(*block)) % sizeof(WORD))
            return 0;
        WORD* entries = (WORD*)(block + 1);
        DWORD count = (block_size - sizeof(*block)) / sizeof(WORD);
        for (DWORD n = 0; n < count; ++n) {
            WORD entry = entries[n];
            WORD type = entry >> 12;
            if (type == IMAGE_REL_BASED_ABSOLUTE)
                continue;
            if (type != IMAGE_REL_BASED_DIR64 || page > MAXDWORD - (entry & 0xfff))
                return 0;
            DWORD rva = page + (entry & 0xfff);
            if (rva < nt_headers->OptionalHeader.SizeOfHeaders ||
                ((ULONG64)rva + sizeof(ULONG64) > directory.VirtualAddress &&
                 (ULONG64)directory.VirtualAddress + directory.Size > rva))
                return 0;
            ULONG64* slot = (ULONG64*)mapper_pe_rva(buffer, size, nt_headers, rva, sizeof(ULONG64));
            if (!slot)
                return 0;
            *slot += delta;
        }
        cursor += block_size;
    }
    return 1;
}

static int resolve_imports(BYTE* buffer, SIZE_T size, IMAGE_NT_HEADERS64* nt_headers,
                           HANDLE process, ULONG64 peb) {
    IMAGE_DATA_DIRECTORY directory =
        nt_headers->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    if (!directory.VirtualAddress && !directory.Size)
        return 1;
    BYTE* start = mapper_pe_rva(buffer, size, nt_headers, directory.VirtualAddress, directory.Size);
    if (!directory.VirtualAddress || directory.Size < sizeof(IMAGE_IMPORT_DESCRIPTOR) || !start)
        return 0;
    for (SIZE_T cursor = 0; cursor <= directory.Size - sizeof(IMAGE_IMPORT_DESCRIPTOR);
         cursor += sizeof(IMAGE_IMPORT_DESCRIPTOR)) {
        IMAGE_IMPORT_DESCRIPTOR descriptor;
        memcpy(&descriptor, start + cursor, sizeof(descriptor));
        if (!descriptor.Name)
            return !descriptor.FirstThunk && !descriptor.OriginalFirstThunk;
        char* name = mapper_pe_string(buffer, size, nt_headers, descriptor.Name, 128);
        wchar_t wide[128];
        if (!name || !*name ||
            !MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, name, -1, wide, 128))
            return 0;
        ULONG64 module = remote_module_base(process, peb, wide);
        if (!module && remote_load(process, name))
            module = remote_module_base(process, peb, wide);
        if (!module) {
            fprintf(stderr, "unavailable import module: %s\n", name);
            return 0;
        }
        DWORD lookup =
            descriptor.OriginalFirstThunk ? descriptor.OriginalFirstThunk : descriptor.FirstThunk;
        if (descriptor.FirstThunk < nt_headers->OptionalHeader.SizeOfHeaders)
            return 0;
        int terminated = 0;
        for (SIZE_T n = 0; n < 1048576; ++n) {
            SIZE_T offset = n * sizeof(IMAGE_THUNK_DATA64);
            if (!lookup || !descriptor.FirstThunk || offset > MAXDWORD - lookup ||
                offset > MAXDWORD - descriptor.FirstThunk)
                return 0;
            IMAGE_THUNK_DATA64* original = (IMAGE_THUNK_DATA64*)mapper_pe_rva(
                buffer, size, nt_headers, lookup + (DWORD)offset, sizeof(*original));
            IMAGE_THUNK_DATA64* iat = (IMAGE_THUNK_DATA64*)mapper_pe_rva(
                buffer, size, nt_headers, descriptor.FirstThunk + (DWORD)offset, sizeof(*iat));
            if (!original || !iat)
                return 0;
            ULONG64 symbol = original->u1.AddressOfData;
            if (!symbol) {
                terminated = 1;
                break;
            }
            ULONG64 resolved = 0;
            if (symbol & IMAGE_ORDINAL_FLAG64) {
                if (symbol & ~(IMAGE_ORDINAL_FLAG64 | 0xffffULL)) {
                    MAPPER_SET_FIRST_ERROR(0xc612);
                    return 0;
                }
                char ordinal[16];
                sprintf_s(ordinal, sizeof(ordinal), "#%u", (unsigned)(symbol & 0xffff));
                resolved = remote_export(process, module, peb, ordinal);
            } else {
                if (symbol > MAXDWORD - 2 ||
                    !mapper_pe_rva(buffer, size, nt_headers, (DWORD)symbol, 2))
                    return 0;
                char* function =
                    mapper_pe_string(buffer, size, nt_headers, (DWORD)symbol + 2, 4096);
                if (!function || !*function)
                    return 0;
                resolved = remote_export(process, module, peb, function);
                if (!resolved)
                    fprintf(stderr, "unavailable import: %s!%s\n", name, function);
            }
            if (!resolved)
                return 0;
            iat->u1.Function = resolved;
        }
        if (!terminated)
            return 0;
    }
    return 0; /* Descriptor terminator must fit inside the import directory. */
}

static int remote_call_tls(HANDLE process, ULONG64 function, ULONG64 base) {
    BYTE stub[49];
    LPVOID remote;
    HANDLE thread;
    int ok = 0;
    memset(stub, 0, sizeof(stub));
    stub[0] = 0x48;
    stub[1] = 0xB9;
    *(ULONG64*)(stub + 2) = base; /* mov rcx, base */
    stub[10] = 0x48;
    stub[11] = 0xBA;
    *(ULONG64*)(stub + 12) = 1; /* mov rdx, 1    */
    stub[20] = 0x4D;
    stub[21] = 0x31;
    stub[22] = 0xC0; /* xor r8, r8    */
    stub[23] = 0x48;
    stub[24] = 0xB8;
    *(ULONG64*)(stub + 25) = function; /* mov rax, fn  */
    stub[33] = 0x48;
    stub[34] = 0x83;
    stub[35] = 0xEC;
    stub[36] = 0x28; /* sub rsp, 28h  */
    stub[37] = 0xFF;
    stub[38] = 0xD0; /* call rax      */
    stub[39] = 0x48;
    stub[40] = 0x83;
    stub[41] = 0xC4;
    stub[42] = 0x28; /* add rsp, 28h  */
    stub[43] = 0xB8;
    *(DWORD*)(stub + 44) = 1; /* mov eax, 1: void callback completed */
    stub[48] = 0xC3;          /* ret           */
    remote = VirtualAllocEx(process, NULL, sizeof(stub), MEM_COMMIT | MEM_RESERVE,
                            PAGE_EXECUTE_READWRITE);
    if (remote == NULL)
        return 0;
    if (WriteProcessMemory(process, remote, stub, sizeof(stub), NULL) &&
        FlushInstructionCache(process, remote, sizeof(stub))) {
        thread =
            CreateRemoteThread(process, NULL, 0, (LPTHREAD_START_ROUTINE)remote, NULL, 0, NULL);
        if (thread != NULL) {
            DWORD result = 0;
            DWORD waited = WaitForSingleObject(thread, 5000);
            if (waited == WAIT_OBJECT_0)
                ok = GetExitCodeThread(thread, &result) && result == 1;
            CloseHandle(thread);
            if (waited != WAIT_OBJECT_0) {
                g_remote_pending = 1;
                MAPPER_SET_FIRST_ERROR(0xc636);
                return 0;
            } /* remote still owns the stub */
        }
    }
    VirtualFreeEx(process, remote, 0, MEM_RELEASE);
    return ok;
}

static int remote_call_entry_point(HANDLE process, ULONG64 function, ULONG64 a, ULONG64 b) {
    BYTE stub[52];
    LPVOID remote;
    HANDLE thread;
    int ok = 0;
    memset(stub, 0, sizeof(stub));
    stub[0] = 0x48;
    stub[1] = 0xB9;
    *(ULONG64*)(stub + 2) = a;
    stub[10] = 0x48;
    stub[11] = 0xBA;
    *(ULONG64*)(stub + 12) = b;
    stub[20] = 0x4D;
    stub[21] = 0x31;
    stub[22] = 0xC0; /* DllMain reserved = NULL */
    stub[23] = 0x48;
    stub[24] = 0xB8;
    *(ULONG64*)(stub + 25) = function;
    stub[33] = 0x48;
    stub[34] = 0x83;
    stub[35] = 0xEC;
    stub[36] = 0x28;
    stub[37] = 0xFF;
    stub[38] = 0xD0;
    stub[39] = 0x48;
    stub[40] = 0x83;
    stub[41] = 0xC4;
    stub[42] = 0x28;
    /* Normalize DllMain's BOOL only after a normal return. An exception/exit
     * before this point retains its distinct thread exit status. */
    stub[43] = 0x85;
    stub[44] = 0xC0; /* test eax,eax */
    stub[45] = 0x0F;
    stub[46] = 0x95;
    stub[47] = 0xC0; /* setne al */
    stub[48] = 0x0F;
    stub[49] = 0xB6;
    stub[50] = 0xC0; /* movzx eax,al */
    stub[51] = 0xC3;
    remote = VirtualAllocEx(process, NULL, sizeof(stub), MEM_COMMIT | MEM_RESERVE,
                            PAGE_EXECUTE_READWRITE);
    if (remote == NULL)
        return 0;
    if (WriteProcessMemory(process, remote, stub, sizeof(stub), NULL) &&
        FlushInstructionCache(process, remote, sizeof(stub))) {
        thread =
            CreateRemoteThread(process, NULL, 0, (LPTHREAD_START_ROUTINE)remote, NULL, 0, NULL);
        if (thread != NULL) {
            DWORD result = 0;
            DWORD waited = WaitForSingleObject(thread, 5000);
            if (waited == WAIT_OBJECT_0)
                ok = GetExitCodeThread(thread, &result) && result == 1;
            CloseHandle(thread);
            if (waited != WAIT_OBJECT_0) {
                g_remote_pending = 1;
                MAPPER_SET_FIRST_ERROR(0xc636);
                return 0;
            } /* remote still owns the stub */
        }
    }
    VirtualFreeEx(process, remote, 0, MEM_RELEASE);
    return ok;
}

static DWORD g_tls_index;
static int g_tls_allocated;

/* Publish the TLS index after image writes and before any payload callback or entry. */
static int setup_tls(HANDLE process, BYTE* buffer, SIZE_T size, IMAGE_NT_HEADERS64* nt_headers,
                     ULONG64 base) {
    IMAGE_DATA_DIRECTORY directory =
        nt_headers->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_TLS];
    IMAGE_TLS_DIRECTORY64* tls;
    DWORD index_rva;
    DWORD index = TLS_OUT_OF_INDEXES;
    HANDLE thread;

    if (!directory.VirtualAddress && !directory.Size) {
        g_tls_index = 0;
        return 1;
    }
    tls = (IMAGE_TLS_DIRECTORY64*)mapper_pe_rva(buffer, size, nt_headers, directory.VirtualAddress,
                                                sizeof(*tls));
    if (!tls || directory.Size < sizeof(*tls) ||
        !mapper_pe_va_rva(tls->AddressOfIndex, base, &index_rva) ||
        index_rva >= nt_headers->OptionalHeader.SizeOfImage ||
        sizeof(index) > nt_headers->OptionalHeader.SizeOfImage - index_rva)
        return 0;
    ULONG64 allocate = remote_system_export(process, "TlsAlloc");
    if (!allocate)
        return 0;

    thread = CreateRemoteThread(process, NULL, 0, (LPTHREAD_START_ROUTINE)allocate, NULL, 0, NULL);
    if (thread == NULL) {
        MAPPER_SET_FIRST_ERROR(0xc613);
        return 0;
    }
    /* Kernel32 slot allocation owns no image pointer. Join it before deciding
     * which slot a failed preparation must release (slot zero is valid). */
    DWORD waited = WaitForSingleObject(thread, MAPPER_REMOTE_WAIT_MS);
    if (waited != WAIT_OBJECT_0 || !GetExitCodeThread(thread, &index)) {
        g_remote_pending = 1;
        MAPPER_SET_FIRST_ERROR(0xc635);
        CloseHandle(thread);
        return 0;
    }
    CloseHandle(thread);
    if (index == TLS_OUT_OF_INDEXES)
        return 0;
    g_tls_index = index;
    g_tls_allocated = 1;
    if (!WriteProcessMemory(process, (LPVOID)(base + index_rva), &index, sizeof(index), NULL))
        return 0;

    /* Workers copy their own TLS template; no unused remote block is needed. */

    return 1;
}

static ULONG64 g_loader_entry_address = 0;
static ULONG64 g_loader_name_address = 0;
static int g_loader_list_unknown = 0;

static DWORD change_loader_list(HANDLE process, ULONG64 peb, ULONG64 entry, DWORD operation) {
    loader_list_request request = {0};
    ULONG64 ntdll = remote_module_base(process, peb, L"ntdll.dll");
    LPVOID arguments = NULL;
    LPVOID code = NULL;
    DWORD result = LIST_UNCHANGED;
    DWORD old;
    ULONGLONG deadline = GetTickCount64() + 5000;
    request.lock = (list_lock_fn)remote_export(process, ntdll, peb, "LdrLockLoaderLock");
    request.unlock = (list_unlock_fn)remote_export(process, ntdll, peb, "LdrUnlockLoaderLock");
    request.read = (list_read_fn)remote_system_export(process, "ReadProcessMemory");
    request.write = (list_write_fn)remote_system_export(process, "WriteProcessMemory");
    if (!request.lock || !request.unlock || !request.read || !request.write)
        return result;
    request.peb = peb;
    request.entry = entry;
    request.operation = operation;
    arguments =
        VirtualAllocEx(process, NULL, sizeof(request), MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    code = VirtualAllocEx(process, NULL, sizeof(loader_list_worker_bytes), MEM_COMMIT | MEM_RESERVE,
                          PAGE_READWRITE);
    if (!arguments || !code ||
        !WriteProcessMemory(process, code, loader_list_worker_bytes,
                            sizeof(loader_list_worker_bytes), NULL) ||
        !VirtualProtectEx(process, code, sizeof(loader_list_worker_bytes), PAGE_EXECUTE_READ,
                          &old) ||
        !FlushInstructionCache(process, code, sizeof(loader_list_worker_bytes)))
        goto done;
    do {
        HANDLE thread;
        DWORD waited;
        DWORD exited;
        request.result = LIST_UNKNOWN;
        if (!WriteProcessMemory(process, arguments, &request, sizeof(request), NULL))
            break;
        thread =
            CreateRemoteThread(process, NULL, 0, (LPTHREAD_START_ROUTINE)code, arguments, 0, NULL);
        if (!thread)
            break;
        waited = WaitForSingleObject(thread, 5000);
        if (waited != WAIT_OBJECT_0) {
            CloseHandle(thread);
            /* A worker with unknown completion still owns its code and data. */
            return LIST_UNKNOWN;
        }
        result = LIST_UNKNOWN;
        if (GetExitCodeThread(thread, &exited) &&
            ReadProcessMemory(process, arguments, &request, sizeof(request), NULL) &&
            exited == request.result && request.result <= LIST_BUSY)
            result = request.result;
        CloseHandle(thread);
        if (result != LIST_BUSY)
            break;
        Sleep(10);
    } while (GetTickCount64() < deadline);
done:
    if (code)
        VirtualFreeEx(process, code, 0, MEM_RELEASE);
    if (arguments)
        VirtualFreeEx(process, arguments, 0, MEM_RELEASE);
    return result;
}

static int register_module(HANDLE process, ULONG64 peb, ULONG64 base, ULONG64 entry,
                           DWORD image_size, const wchar_t* name) {
    ULONG64 module;
    ULONG64 remote_name;
    BYTE buffer[0x100];
    size_t name_chars = wcslen(name) + 1;
    SIZE_T name_bytes = name_chars * sizeof(wchar_t);
    USHORT length = (USHORT)((name_chars - 1) * sizeof(wchar_t));

    if (peb == 0)
        return 0;

    remote_name = (ULONG64)VirtualAllocEx(process, NULL, name_bytes, MEM_COMMIT | MEM_RESERVE,
                                          PAGE_READWRITE);
    module = (ULONG64)VirtualAllocEx(process, NULL, sizeof(buffer), MEM_COMMIT | MEM_RESERVE,
                                     PAGE_READWRITE);
    if (remote_name == 0 || module == 0) {
        if (remote_name)
            VirtualFreeEx(process, (LPVOID)remote_name, 0, MEM_RELEASE);
        if (module)
            VirtualFreeEx(process, (LPVOID)module, 0, MEM_RELEASE);
        return 0;
    }
    if (!WriteProcessMemory(process, (LPVOID)remote_name, name, name_bytes, NULL)) {
        VirtualFreeEx(process, (LPVOID)remote_name, 0, MEM_RELEASE);
        VirtualFreeEx(process, (LPVOID)module, 0, MEM_RELEASE);
        return 0;
    }

    memset(buffer, 0, sizeof(buffer));
    *(ULONG64*)(buffer + 0x30) = base;       /* DllBase    */
    *(ULONG64*)(buffer + 0x38) = entry;      /* EntryPoint */
    *(ULONG32*)(buffer + 0x40) = image_size; /* SizeOfImage*/
    *(USHORT*)(buffer + 0x48) = length;      /* FullDllName*/
    *(USHORT*)(buffer + 0x4A) = (USHORT)name_bytes;
    *(ULONG64*)(buffer + 0x50) = remote_name;
    *(USHORT*)(buffer + 0x58) = length; /* BaseDllName*/
    *(USHORT*)(buffer + 0x5A) = (USHORT)name_bytes;
    *(ULONG64*)(buffer + 0x60) = remote_name;

    *(ULONG32*)(buffer + 0x68) = 0x00000004; /* LDRP_IMAGE_DLL */
    *(USHORT*)(buffer + 0x6c) = 0xFFFF;      /* ObsoleteLoadCount */
    *(USHORT*)(buffer + 0x6e) = 0;           /* TlsIndex */
    /* The worker chooses the stable loader node while holding the loader lock. */
    if (!WriteProcessMemory(process, (LPVOID)module, buffer, sizeof(buffer), NULL)) {
        VirtualFreeEx(process, (LPVOID)remote_name, 0, MEM_RELEASE);
        VirtualFreeEx(process, (LPVOID)module, 0, MEM_RELEASE);
        return 0;
    }

    DWORD result = change_loader_list(process, peb, module, LIST_ATTACH);
    if (result != LIST_COMMITTED) {
        if (result == LIST_UNKNOWN) {
            g_loader_entry_address = module;
            g_loader_name_address = remote_name;
            g_loader_list_unknown = 1;
        } else {
            VirtualFreeEx(process, (LPVOID)module, 0, MEM_RELEASE);
            VirtualFreeEx(process, (LPVOID)remote_name, 0, MEM_RELEASE);
        }
        MAPPER_SET_FIRST_ERROR(0xc614);
        return 0;
    }
    g_loader_entry_address = module;
    g_loader_name_address = remote_name;
    g_loader_list_unknown = 0;
    return 1;
}

static int unregister_module(HANDLE process) {
    ULONG64 entry = g_loader_entry_address;
    if (!entry)
        return 1;
    if (g_loader_list_unknown)
        return 0;
    DWORD result = change_loader_list(process, remote_peb(process), entry, LIST_DETACH);
    if (result != LIST_COMMITTED) {
        if (result == LIST_UNKNOWN)
            g_loader_list_unknown = 1;
        MAPPER_SET_FIRST_ERROR(0xc615);
        return 0;
    }
    VirtualFreeEx(process, (LPVOID)entry, 0, MEM_RELEASE);
    if (g_loader_name_address)
        VirtualFreeEx(process, (LPVOID)g_loader_name_address, 0, MEM_RELEASE);
    g_loader_entry_address = 0;
    g_loader_name_address = 0;
    return 1;
}

static int mapper_target_x64(HANDLE process) {
    typedef BOOL(WINAPI * architecture_fn)(HANDLE, USHORT*, USHORT*);
    architecture_fn architecture =
        (architecture_fn)GetProcAddress(GetModuleHandleW(L"kernel32.dll"), "IsWow64Process2");
    if (architecture) {
        USHORT machine = 0;
        USHORT native = 0;
        return architecture(process, &machine, &native) &&
               (machine == IMAGE_FILE_MACHINE_AMD64 ||
                (!machine && native == IMAGE_FILE_MACHINE_AMD64));
    }
    BOOL wow64 = TRUE;
    SYSTEM_INFO system;
    GetNativeSystemInfo(&system);
    return system.wProcessorArchitecture == PROCESSOR_ARCHITECTURE_AMD64 &&
           IsWow64Process(process, &wow64) && !wow64;
}

static int manual_map(HANDLE process, DWORD pid, BYTE* buffer, SIZE_T size,
                      const unsigned char key[32], ULONG64* out_base) {
    (void)pid;
    IMAGE_NT_HEADERS64* nt_headers;
    ULONG64 peb;
    SIZE_T image_size;
    ULONG64 base = 0;
    IMAGE_SECTION_HEADER* section;
    int payload_started = 0;
    if (out_base)
        *out_base = 0;
    if (g_loader_entry_address || g_loader_list_unknown || g_remote_pending) {
        MAPPER_SET_FIRST_ERROR(0xc616);
        return 0;
    }
    nt_headers = mapper_pe_open(buffer, size);
    if (!nt_headers || !nt_headers->OptionalHeader.AddressOfEntryPoint ||
        !mapper_pe_rva(buffer, size, nt_headers, nt_headers->OptionalHeader.AddressOfEntryPoint,
                       1) ||
        !mapper_target_x64(process)) {
        MAPPER_SET_FIRST_ERROR(0xc617);
        return 0;
    }
    peb = remote_peb(process);
    image_size = nt_headers->OptionalHeader.SizeOfImage;
    g_tls_index = 0;
    g_tls_allocated = 0;
    ZeroMemory(g_owned_imports, sizeof(g_owned_imports));
    g_owned_import_count = 0;
    if (peb == 0) {
        MAPPER_SET_FIRST_ERROR(0xc618);
        goto mapping_failed;
    }

    base = (ULONG64)VirtualAllocEx(process, NULL, image_size, MEM_COMMIT | MEM_RESERVE,
                                   PAGE_READWRITE);
    if (base == 0) {
        MAPPER_SET_FIRST_ERROR(0xc619);
        goto mapping_failed;
    }

    if (!apply_relocations(buffer, size, nt_headers, nt_headers->OptionalHeader.ImageBase, base))
        goto mapping_failed;
    if (!resolve_imports(buffer, size, nt_headers, process, peb)) {
        MAPPER_SET_FIRST_ERROR(0xc61a);
        goto mapping_failed;
    }

    if (!WriteProcessMemory(process, (LPVOID)base, buffer, nt_headers->OptionalHeader.SizeOfHeaders,
                            NULL))
        goto mapping_failed;
    section = IMAGE_FIRST_SECTION(nt_headers);
    for (WORD i = 0; i < nt_headers->FileHeader.NumberOfSections; ++i) {
        if (section[i].SizeOfRawData == 0)
            continue;
        if (!WriteProcessMemory(process, (LPVOID)(base + section[i].VirtualAddress),
                                buffer + section[i].PointerToRawData, section[i].SizeOfRawData,
                                NULL))
            goto mapping_failed;
    }
    for (WORD i = 0; i < nt_headers->FileHeader.NumberOfSections; ++i) {
        DWORD protect = PAGE_READONLY;
        DWORD old;
        if (section[i].Characteristics & IMAGE_SCN_MEM_EXECUTE)
            protect = PAGE_EXECUTE_READ;
        if (section[i].Characteristics & IMAGE_SCN_MEM_WRITE)
            protect = PAGE_READWRITE;
        if (!VirtualProtectEx(process, (LPVOID)(base + section[i].VirtualAddress),
                              section[i].Misc.VirtualSize, protect, &old))
            goto mapping_failed;
    }
    {
        ULONG64 destination = remote_export(process, base, peb, "catfood_image_base");
        if (!destination ||
            !WriteProcessMemory(process, (LPVOID)destination, &base, sizeof(base), NULL))
            goto mapping_failed;
    }
    if (key) {
        ULONG64 destination = remote_export(process, base, peb, "catfood_session_key");
        if (!destination || !WriteProcessMemory(process, (LPVOID)destination, key, 32, NULL))
            goto mapping_failed;
    }
    if (!register_module(process, peb, base, base + nt_headers->OptionalHeader.AddressOfEntryPoint,
                         nt_headers->OptionalHeader.SizeOfImage, L"catfood.dll"))
        goto mapping_failed;
    if (g_owned_import_count) {
        ULONG64 owned = remote_export(process, base, peb, "catfood_owned_imports");
        if (!owned || !WriteProcessMemory(process, (LPVOID)owned, g_owned_imports,
                                          sizeof(g_owned_imports), NULL))
            goto mapping_failed;
    }
    if (!setup_tls(process, buffer, size, nt_headers, base))
        goto mapping_failed;
    if (!FlushInstructionCache(process, (LPCVOID)base, image_size))
        goto mapping_failed;
    {
        IMAGE_DATA_DIRECTORY directory =
            nt_headers->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_TLS];
        if (directory.VirtualAddress && directory.Size) {
            IMAGE_TLS_DIRECTORY64* tls = (IMAGE_TLS_DIRECTORY64*)mapper_pe_rva(
                buffer, size, nt_headers, directory.VirtualAddress, sizeof(*tls));
            if (!tls)
                goto mapping_failed;
            if (tls->AddressOfCallBacks) {
                DWORD callbacks_rva;
                int terminated = 0;
                if (!mapper_pe_va_rva(tls->AddressOfCallBacks, base, &callbacks_rva))
                    goto mapping_failed;
                for (DWORD i = 0; i < 1024; ++i) {
                    if (i * sizeof(ULONG64) > MAXDWORD - callbacks_rva)
                        goto mapping_failed;
                    ULONG64* callback = (ULONG64*)mapper_pe_rva(buffer, size, nt_headers,
                                                                callbacks_rva + i * sizeof(ULONG64),
                                                                sizeof(*callback));
                    DWORD callback_rva;
                    if (!callback)
                        goto mapping_failed;
                    if (!*callback) {
                        terminated = 1;
                        break;
                    }
                    if (!mapper_pe_va_rva(*callback, base, &callback_rva) ||
                        !mapper_pe_rva(buffer, size, nt_headers, callback_rva, 1))
                        goto mapping_failed;
                    payload_started = 1;
                    if (!remote_call_tls(process, *callback, base))
                        goto mapping_failed;
                }
                if (!terminated)
                    goto mapping_failed;
            }
        }
    }

    /* DllMain registers unwind metadata before starting workers; LuaJIT needs it for errors. */
    payload_started = 1;
    if (!remote_call_entry_point(process, base + nt_headers->OptionalHeader.AddressOfEntryPoint,
                                 base, 1)) {
        MAPPER_SET_FIRST_ERROR(0xc61d);
        goto mapping_failed;
    }
    {
        DWORD still_running = 0;
        int alive = GetExitCodeProcess(process, &still_running) && still_running == STILL_ACTIVE;
        if (!alive)
            MAPPER_SET_FIRST_ERROR(0xc602);
    }
    if (!unregister_module(process))
        goto mapping_failed;
    if (out_base != NULL)
        *out_base = base;
    return 1;
mapping_failed:
    if (g_remote_pending) {
        /* An unjoined remote worker may still use this image or its imports. */
        if (out_base)
            *out_base = base;
        return 0;
    }
    if (g_loader_list_unknown) {
        MAPPER_SET_FIRST_ERROR(0xc61e);
        if (out_base)
            *out_base = base;
        return 0;
    }
    if (!payload_started) {
        if (!release_owned_imports(process)) {
            if (out_base)
                *out_base = base;
            return 0;
        }
        if (g_loader_entry_address)
            unregister_module(process);
        if (g_loader_entry_address) {
            /* Retain the image while a surviving loader-list link still references it. */
            MAPPER_SET_FIRST_ERROR(0xc61f);
            if (out_base)
                *out_base = base;
            return 0;
        }
        if (g_tls_allocated) {
            ULONG64 free_slot = remote_system_export(process, "TlsFree");
            HANDLE release =
                free_slot ? CreateRemoteThread(process, NULL, 0, (LPTHREAD_START_ROUTINE)free_slot,
                                               (LPVOID)(ULONG_PTR)g_tls_index, 0, NULL)
                          : NULL;
            if (release) {
                DWORD released = 0;
                DWORD waited = WaitForSingleObject(release, MAPPER_REMOTE_WAIT_MS);
                int joined =
                    waited == WAIT_OBJECT_0 && GetExitCodeThread(release, &released) && released;
                CloseHandle(release);
                if (!joined) {
                    g_remote_pending = 1;
                    MAPPER_SET_FIRST_ERROR(0xc637);
                    if (out_base)
                        *out_base = base;
                    return 0;
                }
            } else
                MAPPER_SET_FIRST_ERROR(0xc620);
        }
        if (base)
            VirtualFreeEx(process, (LPVOID)base, 0, MEM_RELEASE);
        g_tls_index = 0;
        g_tls_allocated = 0;
    } else {
        /* Callbacks/entry may have published pointers or spawned threads. Retain
         * their image/TLS rather than freeing memory still owned by the host. */
        MAPPER_SET_FIRST_ERROR(0xc621);
        if (out_base)
            *out_base = base;
    }
    return 0;
}

int catfood_map(HANDLE process, DWORD pid, unsigned char* buffer, size_t size,
                unsigned long long* base) {
    return catfood_map_with_key(process, pid, buffer, size, NULL, base);
}

int catfood_map_with_key(HANDLE process, DWORD pid, unsigned char* buffer, size_t size,
                         const unsigned char key[32], unsigned long long* base) {
    g_mapper_error = 0;
    if (!process || !pid || !buffer || !size || !base) {
        g_mapper_error = ERROR_INVALID_PARAMETER;
        return 0;
    }
    int ok = manual_map(process, pid, buffer, size, key, (ULONG64*)base);
    if (!ok && !g_mapper_error)
        g_mapper_error = ERROR_GEN_FAILURE;
    return ok;
}

int catfood_validate(unsigned char* buffer, size_t size) {
    return mapper_pe_open(buffer, size) != NULL;
}

unsigned long catfood_mapper_error(void) {
    return g_mapper_error;
}
