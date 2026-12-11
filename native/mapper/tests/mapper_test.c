#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include "../catfood_mapper.h"
#include "../pe_checked.h"

static IMAGE_THUNK_DATA64* first_ordinal(BYTE* image, SIZE_T size) {
    IMAGE_NT_HEADERS64* nt_headers = mapper_pe_open(image, size);
    if (!nt_headers)
        return NULL;
    IMAGE_DATA_DIRECTORY directory =
        nt_headers->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    for (DWORD offset = 0; offset + sizeof(IMAGE_IMPORT_DESCRIPTOR) <= directory.Size;
         offset += sizeof(IMAGE_IMPORT_DESCRIPTOR)) {
        IMAGE_IMPORT_DESCRIPTOR* entry = (IMAGE_IMPORT_DESCRIPTOR*)mapper_pe_rva(
            image, size, nt_headers, directory.VirtualAddress + offset, sizeof(*entry));
        if (!entry || !entry->Name)
            return NULL;
        DWORD lookup = entry->OriginalFirstThunk ? entry->OriginalFirstThunk : entry->FirstThunk;
        for (DWORD i = 0; i < 1024; i++) {
            IMAGE_THUNK_DATA64* thunk = (IMAGE_THUNK_DATA64*)mapper_pe_rva(
                image, size, nt_headers, lookup + i * sizeof(*thunk), sizeof(*thunk));
            if (!thunk || !thunk->u1.AddressOfData)
                break;
            if (thunk->u1.Ordinal & IMAGE_ORDINAL_FLAG64)
                return thunk;
        }
    }
    return NULL;
}

int wmain(int argc, wchar_t** argv) {
    if (argc != 2)
        return 2;
    unsigned char invalid[4] = {'n', 'o', 'p', 'e'};
    if (catfood_validate(invalid, sizeof(invalid)))
        return 3;
    HANDLE event = CreateEventW(NULL, TRUE, FALSE, L"Local\\CatfoodMapperFixture");
    if (!event)
        return 4;
    HANDLE file = CreateFileW(argv[1], GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING,
                              FILE_ATTRIBUTE_NORMAL, NULL);
    LARGE_INTEGER length;
    DWORD read = 0;
    if (file == INVALID_HANDLE_VALUE || !GetFileSizeEx(file, &length) || length.QuadPart <= 0 ||
        length.QuadPart > 64 * 1024 * 1024)
        return 5;
    unsigned char* image = (unsigned char*)malloc((size_t)length.QuadPart);
    if (!image || !ReadFile(file, image, (DWORD)length.QuadPart, &read, NULL) ||
        read != (DWORD)length.QuadPart)
        return 6;
    CloseHandle(file);
    if (!catfood_validate(image, (size_t)length.QuadPart))
        return 7;
    unsigned long long base = 0;
    BYTE* malformed = (BYTE*)malloc((SIZE_T)length.QuadPart);
    if (!malformed)
        return 10;
    memcpy(malformed, image, (SIZE_T)length.QuadPart);
    IMAGE_THUNK_DATA64* ordinal = first_ordinal(malformed, (SIZE_T)length.QuadPart);
    if (!ordinal)
        return 10;
    ordinal->u1.Ordinal |= 1ULL << 32;
    if (catfood_map(GetCurrentProcess(), GetCurrentProcessId(), malformed, (SIZE_T)length.QuadPart,
                    &base) ||
        base || catfood_mapper_error() != 0xc612 || WaitForSingleObject(event, 0) != WAIT_TIMEOUT)
        return 11;
    free(malformed);
    int mapped = catfood_map(GetCurrentProcess(), GetCurrentProcessId(), image,
                             (size_t)length.QuadPart, &base);
    free(image);
    if (!mapped) {
        fwprintf(stderr, L"self-map failed: 0x%lx (base 0x%llx)\n", catfood_mapper_error(), base);
        return 8;
    }
    if (!base || WaitForSingleObject(event, 1000) != WAIT_OBJECT_0)
        return 9;
    CloseHandle(event);
    puts("mapper self-map passed");
    return 0;
}
