#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <wchar.h>
#include <bcrypt.h>
#include <io.h>
#include <fcntl.h>
#include "catfood_mapper.h"
#include "retire_runtime.h"

static unsigned char* read_image(const wchar_t* path, size_t* image_size) {
    HANDLE file = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING,
                              FILE_ATTRIBUTE_NORMAL, NULL);
    LARGE_INTEGER length;
    DWORD bytes_read = 0;
    unsigned char* image = NULL;
    if (file == INVALID_HANDLE_VALUE)
        return NULL;
    if (GetFileSizeEx(file, &length) && length.QuadPart > 0 &&
        length.QuadPart <= 64 * 1024 * 1024) {
        image = (unsigned char*)malloc((size_t)length.QuadPart);
        if (image && ReadFile(file, image, (DWORD)length.QuadPart, &bytes_read, NULL) &&
            bytes_read == (DWORD)length.QuadPart)
            *image_size = (size_t)length.QuadPart;
        else {
            free(image);
            image = NULL;
        }
    }
    CloseHandle(file);
    return image;
}

static unsigned char* read_embedded_image(size_t* image_size) {
    HRSRC resource = FindResourceW(NULL, MAKEINTRESOURCEW(101), MAKEINTRESOURCEW(10));
    if (!resource)
        return NULL;
    DWORD length = SizeofResource(NULL, resource);
    HGLOBAL loaded = LoadResource(NULL, resource);
    const void* bytes = loaded ? LockResource(loaded) : NULL;
    if (!bytes || !length || length > 64 * 1024 * 1024)
        return NULL;
    unsigned char* image = (unsigned char*)malloc(length);
    if (!image)
        return NULL;
    memcpy(image, bytes, length);
    *image_size = length;
    return image;
}

static int is_java_process(HANDLE process) {
    wchar_t path[32768];
    DWORD length = (DWORD)(sizeof(path) / sizeof(path[0]));
    if (!QueryFullProcessImageNameW(process, 0, path, &length))
        return 0;
    const wchar_t* executable_name = wcsrchr(path, L'\\');
    executable_name = executable_name ? executable_name + 1 : path;
    return _wcsicmp(executable_name, L"javaw.exe") == 0 ||
           _wcsicmp(executable_name, L"java.exe") == 0;
}

int wmain(int argc, wchar_t** argv) {
    if (argc < 3 || wcscmp(argv[1], L"--pid")) {
        fwprintf(
            stderr,
            L"usage: catfood-mapper --pid <Minecraft Java PID> [--dll <development DLL>] [--replace]\n");
        return 2;
    }
    const wchar_t* dll_path = NULL;
    int replace_existing = 0;
    for (int i = 3; i < argc; i++) {
        if (!wcscmp(argv[i], L"--dll") && !dll_path && i + 1 < argc)
            dll_path = argv[++i];
        else if (!wcscmp(argv[i], L"--replace") && !replace_existing)
            replace_existing = 1;
        else {
            fwprintf(stderr, L"invalid mapper option\n");
            return 2;
        }
    }
    wchar_t* pid_end = NULL;
    unsigned long long parsed_pid = wcstoull(argv[2], &pid_end, 10);
    if (!parsed_pid || parsed_pid > MAXDWORD || !pid_end || *pid_end) {
        fwprintf(stderr, L"invalid PID\n");
        return 2;
    }
    size_t image_size = 0;
    unsigned char* image =
        dll_path ? read_image(dll_path, &image_size) : read_embedded_image(&image_size);
    if (!image) {
        fwprintf(stderr, L"could not load Catfood payload DLL (64 MiB maximum)\n");
        return 2;
    }
    if (!catfood_validate(image, image_size)) {
        fwprintf(stderr, L"payload is not a valid x64 DLL image\n");
        free(image);
        return 2;
    }
    HANDLE process = OpenProcess(PROCESS_CREATE_THREAD | PROCESS_QUERY_LIMITED_INFORMATION |
                                     PROCESS_QUERY_INFORMATION | PROCESS_VM_OPERATION |
                                     PROCESS_VM_WRITE | PROCESS_VM_READ,
                                 FALSE, (DWORD)parsed_pid);
    if (!process || !is_java_process(process)) {
        fwprintf(stderr, L"target must be a running Java process\n");
        if (process)
            CloseHandle(process);
        free(image);
        return 2;
    }
    wchar_t pipe_name[100];
    swprintf_s(pipe_name, 100, L"\\\\.\\pipe\\catfood-%lu", (DWORD)parsed_pid);
    if (replace_existing) {
        unsigned char previous_key[32];
        _setmode(_fileno(stdin), _O_BINARY);
        if (fread(previous_key, 1, sizeof(previous_key), stdin) != sizeof(previous_key) ||
            !retire_runtime((DWORD)parsed_pid, previous_key)) {
            fwprintf(
                stderr,
                L"runtime retirement failed or threads did not exit; replacement was not mapped\n");
            CloseHandle(process);
            free(image);
            return 2;
        }
        SecureZeroMemory(previous_key, sizeof(previous_key));
        wprintf(L"CATFOOD_RETIRED %lu\n", (DWORD)parsed_pid);
        fflush(stdout);
    }
    if (WaitNamedPipeW(pipe_name, 0) || GetLastError() == ERROR_SEM_TIMEOUT) {
        fwprintf(stderr, L"Catfood is already mapped in this Java process\n");
        CloseHandle(process);
        free(image);
        return 2;
    }
    unsigned long long mapped_base = 0;
    unsigned char session_key[32];
    if (BCryptGenRandom(NULL, session_key, sizeof(session_key), BCRYPT_USE_SYSTEM_PREFERRED_RNG) !=
        0) {
        fwprintf(stderr, L"session key generation failed\n");
        CloseHandle(process);
        free(image);
        return 1;
    }
    int mapped = catfood_map_with_key(process, (DWORD)parsed_pid, image, image_size, session_key,
                                      &mapped_base);
    if (mapped) {
        wprintf(L"CATFOOD_SESSION %lu ", (DWORD)parsed_pid);
        for (size_t i = 0; i < sizeof(session_key); ++i)
            wprintf(L"%02x", session_key[i]);
        wprintf(L"\n");
    } else
        fwprintf(stderr, L"mapping failed (code 0x%lx, retained base 0x%llx)\n",
                 catfood_mapper_error(), mapped_base);
    CloseHandle(process);
    free(image);
    return mapped ? 0 : 1;
}
