#include <windows.h>
int catfood_register_unwind(HMODULE image) {
    BYTE* base=(BYTE*)image;
    IMAGE_DOS_HEADER* dos=(IMAGE_DOS_HEADER*)base;
    if(dos->e_magic!=IMAGE_DOS_SIGNATURE)return 0;
    IMAGE_NT_HEADERS64* nt=(IMAGE_NT_HEADERS64*)(base+dos->e_lfanew);
    if(nt->Signature!=IMAGE_NT_SIGNATURE)return 0;
    IMAGE_DATA_DIRECTORY dir=nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_EXCEPTION];
    if(!dir.VirtualAddress || !dir.Size || dir.Size%sizeof(RUNTIME_FUNCTION))return 0;
    return RtlAddFunctionTable((PRUNTIME_FUNCTION)(base+dir.VirtualAddress),dir.Size/sizeof(RUNTIME_FUNCTION),(DWORD64)base)!=FALSE;
}
