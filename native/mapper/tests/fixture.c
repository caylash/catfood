#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <windows.h>

__declspec(dllexport) unsigned long long catfood_image_base;
__declspec(dllexport) unsigned long long catfood_owned_imports[64];
__declspec(dllimport) unsigned catfood_ordinal_value(void);
__declspec(dllimport) DWORD WINAPI catfood_ordinal_forward(void);
__declspec(dllimport) u_short WSAAPI catfood_ordinal_htons(u_short value);

BOOL WINAPI DllMain(HINSTANCE module, DWORD reason, LPVOID reserved) {
    (void)module;
    (void)reserved;
    if (reason == DLL_PROCESS_ATTACH) {
        u_short value = (u_short)GetCurrentProcessId();
        if (ntohs(htons(value)) != value)
            return FALSE;
        if (catfood_ordinal_value() != 0xC47F00D ||
            catfood_ordinal_forward() != GetCurrentProcessId() ||
            catfood_ordinal_htons(value) != htons(value))
            return FALSE;
        HANDLE event = OpenEventW(EVENT_MODIFY_STATE, FALSE, L"Local\\CatfoodMapperFixture");
        if (event) {
            SetEvent(event);
            CloseHandle(event);
        }
    }
    return TRUE;
}
