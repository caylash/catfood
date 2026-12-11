#include <windows.h>

/* The mapper initializes the loader thread's PE TLS. New native threads need
 * their own copy of the image's TLS template before entering the CRT/LuaJIT. */
void* catfood_tls_attach(HMODULE image) {
    BYTE* base=(BYTE*)image;
    IMAGE_DOS_HEADER* dos=(IMAGE_DOS_HEADER*)base;
    IMAGE_NT_HEADERS64* nt=(IMAGE_NT_HEADERS64*)(base+dos->e_lfanew);
    IMAGE_DATA_DIRECTORY dir=nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_TLS];
    if(!dir.VirtualAddress)return (void*)1;
    IMAGE_TLS_DIRECTORY64* tls=(IMAGE_TLS_DIRECTORY64*)(base+dir.VirtualAddress);
    ULONG index=*(ULONG*)tls->AddressOfIndex;
    SIZE_T initial=(SIZE_T)(tls->EndAddressOfRawData-tls->StartAddressOfRawData);
    SIZE_T total=initial+tls->SizeOfZeroFill;
    void* block=HeapAlloc(GetProcessHeap(),HEAP_ZERO_MEMORY,total?total:1);
    if(!block)return NULL;
    if(initial)CopyMemory(block,(void*)tls->StartAddressOfRawData,initial);
    if(!TlsSetValue(index,block)){HeapFree(GetProcessHeap(),0,block);return NULL;}
    return block;
}

void catfood_tls_detach(HMODULE image,void* block) {
    if(!block || block==(void*)1)return;
    BYTE* base=(BYTE*)image;
    IMAGE_DOS_HEADER* dos=(IMAGE_DOS_HEADER*)base;
    IMAGE_NT_HEADERS64* nt=(IMAGE_NT_HEADERS64*)(base+dos->e_lfanew);
    IMAGE_TLS_DIRECTORY64* tls=(IMAGE_TLS_DIRECTORY64*)(base+nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_TLS].VirtualAddress);
    TlsSetValue(*(ULONG*)tls->AddressOfIndex,NULL);
    HeapFree(GetProcessHeap(),0,block);
}
