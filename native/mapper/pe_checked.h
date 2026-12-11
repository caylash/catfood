#ifndef CATFOOD_PE_CHECKED_H
#define CATFOOD_PE_CHECKED_H
#include <windows.h>
#include <string.h>

/* Raw files are not section-mapped: never substitute raw+rva for a missing section. */
static IMAGE_NT_HEADERS64* mapper_pe_open(BYTE* raw_image, SIZE_T size) {
    if (!raw_image || size < sizeof(IMAGE_DOS_HEADER))
        return NULL;
    IMAGE_DOS_HEADER* dos_header = (IMAGE_DOS_HEADER*)raw_image;
    if (dos_header->e_magic != IMAGE_DOS_SIGNATURE || dos_header->e_lfanew < 0 ||
        (SIZE_T)dos_header->e_lfanew > size ||
        size - (SIZE_T)dos_header->e_lfanew < sizeof(IMAGE_NT_HEADERS64))
        return NULL;
    IMAGE_NT_HEADERS64* nt_headers = (IMAGE_NT_HEADERS64*)(raw_image + dos_header->e_lfanew);
    if (nt_headers->Signature != IMAGE_NT_SIGNATURE ||
        nt_headers->FileHeader.Machine != IMAGE_FILE_MACHINE_AMD64 ||
        !(nt_headers->FileHeader.Characteristics & IMAGE_FILE_DLL) ||
        nt_headers->FileHeader.SizeOfOptionalHeader != sizeof(IMAGE_OPTIONAL_HEADER64) ||
        nt_headers->OptionalHeader.Magic != IMAGE_NT_OPTIONAL_HDR64_MAGIC ||
        nt_headers->OptionalHeader.NumberOfRvaAndSizes > 16 ||
        nt_headers->OptionalHeader.NumberOfRvaAndSizes < IMAGE_DIRECTORY_ENTRY_TLS + 1 ||
        !nt_headers->FileHeader.NumberOfSections || nt_headers->FileHeader.NumberOfSections > 96 ||
        !nt_headers->OptionalHeader.SizeOfImage ||
        nt_headers->OptionalHeader.SizeOfImage > 536870912 ||
        !nt_headers->OptionalHeader.SizeOfHeaders ||
        nt_headers->OptionalHeader.SizeOfHeaders > size ||
        nt_headers->OptionalHeader.SizeOfHeaders > nt_headers->OptionalHeader.SizeOfImage)
        return NULL;
    SIZE_T section_table_offset = (SIZE_T)dos_header->e_lfanew + sizeof(*nt_headers);
    SIZE_T section_table_bytes =
        (SIZE_T)nt_headers->FileHeader.NumberOfSections * sizeof(IMAGE_SECTION_HEADER);
    if (section_table_offset > nt_headers->OptionalHeader.SizeOfHeaders ||
        section_table_bytes > nt_headers->OptionalHeader.SizeOfHeaders - section_table_offset)
        return NULL;
    IMAGE_SECTION_HEADER* sections = IMAGE_FIRST_SECTION(nt_headers);
    for (WORD n = 0; n < nt_headers->FileHeader.NumberOfSections; ++n) {
        IMAGE_SECTION_HEADER* section = &sections[n];
        DWORD section_span = section->Misc.VirtualSize > section->SizeOfRawData
                                 ? section->Misc.VirtualSize
                                 : section->SizeOfRawData;
        if (section->VirtualAddress > nt_headers->OptionalHeader.SizeOfImage ||
            section_span > nt_headers->OptionalHeader.SizeOfImage - section->VirtualAddress ||
            section->PointerToRawData > size ||
            section->SizeOfRawData > size - section->PointerToRawData)
            return NULL;
        if ((section_span && section->VirtualAddress < nt_headers->OptionalHeader.SizeOfHeaders) ||
            (section->SizeOfRawData &&
             section->PointerToRawData < nt_headers->OptionalHeader.SizeOfHeaders))
            return NULL;
        for (WORD j = 0; j < n; ++j) {
            IMAGE_SECTION_HEADER* other_section = &sections[j];
            DWORD other_section_span =
                other_section->Misc.VirtualSize > other_section->SizeOfRawData
                    ? other_section->Misc.VirtualSize
                    : other_section->SizeOfRawData;
            if (section_span && other_section_span &&
                section->VirtualAddress < other_section->VirtualAddress + other_section_span &&
                other_section->VirtualAddress < section->VirtualAddress + section_span)
                return NULL;
            if (section->SizeOfRawData && other_section->SizeOfRawData &&
                section->PointerToRawData <
                    other_section->PointerToRawData + other_section->SizeOfRawData &&
                other_section->PointerToRawData <
                    section->PointerToRawData + section->SizeOfRawData)
                return NULL;
        }
    }
    return nt_headers;
}

static BYTE* mapper_pe_rva(BYTE* raw_image, SIZE_T size, IMAGE_NT_HEADERS64* nt_headers, DWORD rva,
                           SIZE_T length) {
    if (rva >= nt_headers->OptionalHeader.SizeOfImage ||
        length > nt_headers->OptionalHeader.SizeOfImage - rva)
        return NULL;
    if (rva < nt_headers->OptionalHeader.SizeOfHeaders) {
        return length <= nt_headers->OptionalHeader.SizeOfHeaders - rva && rva <= size &&
                       length <= size - rva
                   ? raw_image + rva
                   : NULL;
    }
    IMAGE_SECTION_HEADER* sections = IMAGE_FIRST_SECTION(nt_headers);
    for (WORD n = 0; n < nt_headers->FileHeader.NumberOfSections; ++n) {
        IMAGE_SECTION_HEADER* section = &sections[n];
        if (rva < section->VirtualAddress ||
            rva - section->VirtualAddress >= section->SizeOfRawData)
            continue;
        SIZE_T offset = rva - section->VirtualAddress;
        if (length > section->SizeOfRawData - offset || section->PointerToRawData > size ||
            offset > size - section->PointerToRawData)
            return NULL;
        offset += section->PointerToRawData;
        return length <= size - offset ? raw_image + offset : NULL;
    }
    return NULL;
}

static char* mapper_pe_string(BYTE* raw_image, SIZE_T size, IMAGE_NT_HEADERS64* nt_headers,
                              DWORD rva, SIZE_T limit) {
    BYTE* string_start = mapper_pe_rva(raw_image, size, nt_headers, rva, 1);
    if (!string_start)
        return NULL;
    for (SIZE_T n = 0; n < limit && n <= MAXDWORD - rva; ++n) {
        BYTE* character = mapper_pe_rva(raw_image, size, nt_headers, rva + (DWORD)n, 1);
        if (!character || character != string_start + n)
            return NULL;
        if (!*character)
            return (char*)string_start;
    }
    return NULL;
}

static int mapper_pe_va_rva(ULONG64 address, ULONG64 base, DWORD* rva) {
    if (address < base || address - base > MAXDWORD)
        return 0;
    *rva = (DWORD)(address - base);
    return 1;
}
#endif
