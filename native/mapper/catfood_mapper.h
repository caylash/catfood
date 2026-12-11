#pragma once
#include <windows.h>
#include <stddef.h>

/* Returns zero on failure. The target retains the mapped image after success. */
int catfood_map(HANDLE process, DWORD pid, unsigned char* image, size_t image_size,
                unsigned long long* mapped_base);
int catfood_map_with_key(HANDLE process, DWORD pid, unsigned char* image, size_t image_size,
                         const unsigned char session_key[32], unsigned long long* mapped_base);
int catfood_validate(unsigned char* image, size_t image_size);
unsigned long catfood_mapper_error(void);
