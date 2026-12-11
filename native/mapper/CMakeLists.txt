cmake_minimum_required(VERSION 3.22)
project(catfood_mapper C)
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
if(NOT WIN32 OR NOT CMAKE_SIZEOF_VOID_P EQUAL 8)
    message(FATAL_ERROR "Catfood mapper requires 64-bit Windows")
endif()
find_package(
    Python3
    COMPONENTS Interpreter
    REQUIRED)
set(WORKER_HEADER "${CMAKE_CURRENT_BINARY_DIR}/loader_list_worker_bytes.h")
add_custom_command(
    OUTPUT "${WORKER_HEADER}"
    COMMAND
        "${CMAKE_C_COMPILER}" /nologo /c /O2 /GS- /Zl /Gy- /Oi-
        "/Fo${CMAKE_CURRENT_BINARY_DIR}/loader_list_worker.obj"
        "${CMAKE_CURRENT_SOURCE_DIR}/loader_list_worker.c"
    COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_loader_worker.py"
            "${CMAKE_CURRENT_BINARY_DIR}/loader_list_worker.obj" "${WORKER_HEADER}"
    DEPENDS loader_list_worker.c loader_list_shared.h embed_loader_worker.py
    VERBATIM)
add_custom_target(loader_list_worker_code DEPENDS "${WORKER_HEADER}")
add_library(catfood_mapper_core STATIC catfood_mapper.c)
add_dependencies(catfood_mapper_core loader_list_worker_code)
target_include_directories(catfood_mapper_core PRIVATE "${CMAKE_CURRENT_BINARY_DIR}")
target_compile_features(catfood_mapper_core PRIVATE c_std_11)
add_subdirectory("${CMAKE_CURRENT_SOURCE_DIR}/../payload" "${CMAKE_CURRENT_BINARY_DIR}/payload")
file(
    GENERATE
    OUTPUT "${CMAKE_CURRENT_BINARY_DIR}/$<CONFIG>/payload.rc"
    CONTENT "101 RCDATA \"$<TARGET_FILE:catfood_payload>\"\n")
set_source_files_properties("${CMAKE_CURRENT_BINARY_DIR}/$<CONFIG>/payload.rc"
                            PROPERTIES OBJECT_DEPENDS "$<TARGET_FILE:catfood_payload>")
add_executable(catfood-mapper main.c "${CMAKE_CURRENT_BINARY_DIR}/$<CONFIG>/payload.rc")
add_dependencies(catfood-mapper catfood_payload)
target_link_libraries(catfood-mapper PRIVATE catfood_mapper_core bcrypt)

include(CTest)
if(BUILD_TESTING)
    add_library(catfood_mapper_ordinal SHARED tests/ordinal_fixture.c tests/ordinal_fixture.def)
    target_link_libraries(catfood_mapper_ordinal PRIVATE ws2_32)
    add_custom_command(
        TARGET catfood_mapper_ordinal
        POST_BUILD
        COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/tests/ordinal_forward.py"
                "$<TARGET_FILE:catfood_mapper_ordinal>"
        VERBATIM)
    add_library(catfood_mapper_fixture SHARED tests/fixture.c)
    target_link_libraries(catfood_mapper_fixture PRIVATE ws2_32 catfood_mapper_ordinal)
    add_executable(catfood_mapper_test tests/mapper_test.c)
    target_link_libraries(catfood_mapper_test PRIVATE catfood_mapper_core)
    add_test(NAME catfood_mapper_self_map COMMAND catfood_mapper_test
                                                  $<TARGET_FILE:catfood_mapper_fixture>)
endif()
