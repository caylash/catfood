/* Retire threads before mapping a replacement. The old image stays resident. */
static int retirement_io(HANDLE pipe, void* data, DWORD length, int writing) {
    BYTE* bytes = (BYTE*)data;
    ULONGLONG deadline = GetTickCount64() + 5000;
    while (length) {
        OVERLAPPED operation = {0};
        operation.hEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
        if (!operation.hEvent)
            return 0;
        DWORD amount = 0;
        BOOL ok = writing ? WriteFile(pipe, bytes, length, &amount, &operation)
                          : ReadFile(pipe, bytes, length, &amount, &operation);
        if (!ok && GetLastError() == ERROR_IO_PENDING) {
            ULONGLONG now = GetTickCount64();
            DWORD wait =
                WaitForSingleObject(operation.hEvent, now < deadline ? (DWORD)(deadline - now) : 0);
            if (wait == WAIT_OBJECT_0)
                ok = GetOverlappedResult(pipe, &operation, &amount, FALSE);
            else {
                CancelIoEx(pipe, &operation);
                GetOverlappedResult(pipe, &operation, &amount, TRUE);
            }
        }
        CloseHandle(operation.hEvent);
        if (!ok || !amount)
            return 0;
        bytes += amount;
        length -= amount;
    }
    return 1;
}

static int wait_retired_thread(DWORD pid, DWORD id) {
    if (!id)
        return 0;
    HANDLE thread = OpenThread(SYNCHRONIZE | THREAD_QUERY_LIMITED_INFORMATION, FALSE, id);
    if (!thread)
        return GetLastError() == ERROR_INVALID_PARAMETER;
    int ok =
        GetProcessIdOfThread(thread) == pid && WaitForSingleObject(thread, 5000) == WAIT_OBJECT_0;
    CloseHandle(thread);
    return ok;
}

static int retire_runtime(DWORD pid, const unsigned char key[32]) {
    wchar_t name[100];
    swprintf_s(name, 100, L"\\\\.\\pipe\\catfood-control-%lu", pid);
    HANDLE pipe = INVALID_HANDLE_VALUE;
    ULONGLONG deadline = GetTickCount64() + 1000;
    do {
        pipe = CreateFileW(name, GENERIC_READ | GENERIC_WRITE, 0, NULL, OPEN_EXISTING,
                           FILE_FLAG_OVERLAPPED, NULL);
        if (pipe != INVALID_HANDLE_VALUE)
            break;
        Sleep(25);
    } while (GetTickCount64() < deadline);
    if (pipe == INVALID_HANDLE_VALUE)
        return 0;
    unsigned char frame[44];
    unsigned char status = 0;
    DWORD length = 8;
    DWORD threads[2] = {0};
    memcpy(frame, key, 32);
    memcpy(frame + 32, &length, 4);
    memcpy(frame + 36, "\0CF8", 4);
    frame[40] = 1;
    frame[41] = frame[42] = frame[43] = 0;
    int ok = retirement_io(pipe, frame, sizeof(frame), 1) && retirement_io(pipe, &status, 1, 0) &&
             status == 1 && retirement_io(pipe, &length, 4, 0) && length == 8 &&
             retirement_io(pipe, threads, sizeof(threads), 0);
    CloseHandle(pipe);
    return ok && wait_retired_thread(pid, threads[0]) && wait_retired_thread(pid, threads[1]);
}
