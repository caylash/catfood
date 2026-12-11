#include <windows.h>
#include <aclapi.h>
#include <userenv.h>

#include <array>
#include <cstdio>
#include <string>
#include <vector>

namespace {
constexpr wchar_t profileName[] = L"Catfood.LocalDebugger";
constexpr SIZE_T memoryLimitBytes = 128 * 1024 * 1024;
constexpr LONGLONG cpuTimeLimit = 10LL * 10'000'000; // Job time uses 100 ns units.

struct Handle {
    HANDLE value = nullptr;

    Handle() = default;
    explicit Handle(HANDLE handle) : value(handle) {}
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;

    ~Handle() {
        if (value && value != INVALID_HANDLE_VALUE) CloseHandle(value);
    }
};

int fail(const char* message, DWORD code = GetLastError()) {
    std::fprintf(stderr, "%s (%lu)\n", message, code);
    return 1;
}

bool grantAccess(const std::wstring& path, PSID sid, bool directory) {
    const DWORD attributes = GetFileAttributesW(path.c_str());
    if (attributes == INVALID_FILE_ATTRIBUTES) return false;
    if ((attributes & FILE_ATTRIBUTE_REPARSE_POINT) || bool(attributes & FILE_ATTRIBUTE_DIRECTORY) != directory) {
        SetLastError(ERROR_ACCESS_DENIED);
        return false;
    }

    PSECURITY_DESCRIPTOR descriptor = nullptr;
    PACL original = nullptr;
    const DWORD read = GetNamedSecurityInfoW(path.c_str(), SE_FILE_OBJECT, DACL_SECURITY_INFORMATION,
        nullptr, nullptr, &original, nullptr, &descriptor);
    if (read != ERROR_SUCCESS) {
        SetLastError(read);
        return false;
    }

    EXPLICIT_ACCESSW entry{};
    entry.grfAccessPermissions = FILE_GENERIC_READ | FILE_GENERIC_EXECUTE;
    entry.grfAccessMode = GRANT_ACCESS;
    entry.grfInheritance = NO_INHERITANCE;
    BuildTrusteeWithSidW(&entry.Trustee, sid);
    PACL updated = nullptr;
    const DWORD merged = SetEntriesInAclW(1, &entry, original, &updated);
    const DWORD result = merged == ERROR_SUCCESS
        ? SetNamedSecurityInfoW(const_cast<wchar_t*>(path.c_str()), SE_FILE_OBJECT,
              DACL_SECURITY_INFORMATION, nullptr, nullptr, updated, nullptr)
        : merged;
    if (updated) LocalFree(updated);
    LocalFree(descriptor);
    SetLastError(result);
    return result == ERROR_SUCCESS;
}

bool verifyToken(HANDLE process, PSID expectedSid) {
    Handle token;
    if (!OpenProcessToken(process, TOKEN_QUERY, &token.value)) return false;
    DWORD actual = 0, size = 0;
    if (!GetTokenInformation(token.value, TokenIsAppContainer, &actual, sizeof(actual), &size) || !actual)
        return false;
    GetTokenInformation(token.value, TokenAppContainerSid, nullptr, 0, &size);
    if (!size) return false;
    std::vector<unsigned char> buffer(size);
    if (!GetTokenInformation(token.value, TokenAppContainerSid, buffer.data(), size, &size)) return false;
    const auto info = reinterpret_cast<TOKEN_APPCONTAINER_INFORMATION*>(buffer.data());
    if (!info->TokenAppContainer || !EqualSid(info->TokenAppContainer, expectedSid)) return false;
    GetTokenInformation(token.value, TokenCapabilities, nullptr, 0, &size);
    if (!size) return false;
    buffer.resize(size);
    if (!GetTokenInformation(token.value, TokenCapabilities, buffer.data(), size, &size)) return false;
    return reinterpret_cast<TOKEN_GROUPS*>(buffer.data())->GroupCount == 0;
}

bool configureJob(HANDLE job) {
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE |
        JOB_OBJECT_LIMIT_ACTIVE_PROCESS | JOB_OBJECT_LIMIT_PROCESS_MEMORY | JOB_OBJECT_LIMIT_PROCESS_TIME;
    limits.BasicLimitInformation.ActiveProcessLimit = 1;
    limits.BasicLimitInformation.PerProcessUserTimeLimit.QuadPart = cpuTimeLimit;
    limits.ProcessMemoryLimit = memoryLimitBytes;
    if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) {
        return false;
    }

    JOBOBJECT_EXTENDED_LIMIT_INFORMATION actual{};
    if (!QueryInformationJobObject(job, JobObjectExtendedLimitInformation, &actual, sizeof(actual), nullptr)) {
        return false;
    }
    const auto& basic = actual.BasicLimitInformation;
    const DWORD required = limits.BasicLimitInformation.LimitFlags;
    const bool verified = (basic.LimitFlags & required) == required &&
        basic.ActiveProcessLimit == 1 &&
        basic.PerProcessUserTimeLimit.QuadPart == cpuTimeLimit &&
        actual.ProcessMemoryLimit == memoryLimitBytes;
    if (!verified) SetLastError(ERROR_ACCESS_DENIED);
    return verified;
}

bool verifyWorker(HANDLE process, HANDLE job, PSID sid) {
    BOOL inJob = FALSE;
    if (!verifyToken(process, sid) || !IsProcessInJob(process, job, &inJob) || !inJob) return false;
    PROCESS_MITIGATION_DYNAMIC_CODE_POLICY policy{};
    return GetProcessMitigationPolicy(process, ProcessDynamicCodePolicy, &policy, sizeof(policy)) &&
        policy.ProhibitDynamicCode && !policy.AllowThreadOptOut && !policy.AllowRemoteDowngrade;
}

int run(const std::wstring& directory, PSID sid) {
    const std::wstring executable = directory + L"\\luajit.exe";
    const std::wstring driver = directory + L"\\local-debugger.lua";
    const std::wstring bootstrap = directory + L"\\bootstrap.lua";
    if (!grantAccess(directory, sid, true)) return fail("Sandbox directory unavailable");
    for (const auto& file : {executable, driver, bootstrap}) {
        if (!grantAccess(file, sid, false)) return fail("Sandbox file unavailable");
    }

    Handle job{CreateJobObjectW(nullptr, nullptr)};
    if (!job.value) return fail("Sandbox job failed");
    if (!configureJob(job.value)) return fail("Sandbox limits failed");

    const std::array<DWORD, 3> standard{STD_INPUT_HANDLE, STD_OUTPUT_HANDLE, STD_ERROR_HANDLE};
    std::array<Handle, 3> pipes{};
    std::array<HANDLE, 3> inherited{};
    for (size_t i = 0; i < standard.size(); ++i) {
        const HANDLE original = GetStdHandle(standard[i]);
        if (!original || original == INVALID_HANDLE_VALUE || GetFileType(original) != FILE_TYPE_PIPE ||
            !DuplicateHandle(GetCurrentProcess(), original, GetCurrentProcess(), &pipes[i].value, 0, TRUE,
                             DUPLICATE_SAME_ACCESS)) return fail("Sandbox pipes unavailable");
        inherited[i] = pipes[i].value;
    }

    SIZE_T attributeBytes = 0;
    InitializeProcThreadAttributeList(nullptr, 4, 0, &attributeBytes);
    if (!attributeBytes) return fail("Sandbox attributes failed");
    std::vector<unsigned char> attributes(attributeBytes);
    auto list = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(attributes.data());
    if (!InitializeProcThreadAttributeList(list, 4, 0, &attributeBytes)) return fail("Sandbox attributes failed");
    struct AttributeCleanup {
        LPPROC_THREAD_ATTRIBUTE_LIST list;
        ~AttributeCleanup() { DeleteProcThreadAttributeList(list); }
    } cleanup{list};
    SECURITY_CAPABILITIES capabilities{};
    capabilities.AppContainerSid = sid;
    DWORD64 mitigation = PROCESS_CREATION_MITIGATION_POLICY_PROHIBIT_DYNAMIC_CODE_ALWAYS_ON;
    if (!UpdateProcThreadAttribute(list, 0, PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES, &capabilities,
            sizeof(capabilities), nullptr, nullptr) ||
        !UpdateProcThreadAttribute(list, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, inherited.data(),
            sizeof(inherited), nullptr, nullptr) ||
        !UpdateProcThreadAttribute(list, 0, PROC_THREAD_ATTRIBUTE_JOB_LIST, &job.value,
            sizeof(job.value), nullptr, nullptr) ||
        !UpdateProcThreadAttribute(list, 0, PROC_THREAD_ATTRIBUTE_MITIGATION_POLICY, &mitigation,
            sizeof(mitigation), nullptr, nullptr)) return fail("Sandbox policy failed");

    STARTUPINFOEXW startup{};
    startup.StartupInfo.cb = sizeof(startup);
    startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    startup.StartupInfo.hStdInput = inherited[0];
    startup.StartupInfo.hStdOutput = inherited[1];
    startup.StartupInfo.hStdError = inherited[2];
    startup.lpAttributeList = list;
    PROCESS_INFORMATION process{};
    std::wstring command = L"\"" + executable + L"\" -E \"" + driver + L"\" \"" + bootstrap + L"\"";
    if (!CreateProcessW(executable.c_str(), command.data(), nullptr, nullptr, TRUE,
            EXTENDED_STARTUPINFO_PRESENT | CREATE_SUSPENDED | CREATE_NO_WINDOW,
            nullptr, directory.c_str(), &startup.StartupInfo, &process)) return fail("Sandbox launch failed");
    Handle worker{process.hProcess}, thread{process.hThread};
    if (!verifyWorker(worker.value, job.value, sid)) {
        TerminateProcess(worker.value, 1);
        return fail("Sandbox verification failed", ERROR_ACCESS_DENIED);
    }
    if (ResumeThread(thread.value) == DWORD(-1)) {
        TerminateProcess(worker.value, 1);
        return fail("Sandbox resume failed");
    }
    if (WaitForSingleObject(worker.value, INFINITE) != WAIT_OBJECT_0) return fail("Sandbox wait failed");
    DWORD exitCode = 1;
    if (!GetExitCodeProcess(worker.value, &exitCode)) return fail("Sandbox exit failed");
    return static_cast<int>(exitCode);
}
}

int wmain(int argc, wchar_t** argv) {
    if (argc != 2) return fail("Invalid sandbox request", ERROR_INVALID_PARAMETER);
    PSID sid = nullptr;
    HRESULT result = CreateAppContainerProfile(profileName, profileName, L"Local Lua debugger", nullptr, 0, &sid);
    if (result == HRESULT_FROM_WIN32(ERROR_ALREADY_EXISTS))
        result = DeriveAppContainerSidFromAppContainerName(profileName, &sid);
    if (FAILED(result) || !sid) return fail("Sandbox profile unavailable", static_cast<DWORD>(result));
    const int code = run(argv[1], sid);
    FreeSid(sid);
    return code;
}
