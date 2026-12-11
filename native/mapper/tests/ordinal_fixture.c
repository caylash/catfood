#define WIN32_LEAN_AND_MEAN
#include <windows.h>

unsigned catfood_ordinal_value(void) {
    return 0xC47F00D;
}

BOOL WINAPI DllMain(HINSTANCE image, DWORD reason, LPVOID reserved) {
    (void)image;
    (void)reason;
    (void)reserved;
    return TRUE;
}
