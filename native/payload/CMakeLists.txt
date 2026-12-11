cmake_minimum_required(VERSION 3.22)
project(catfood_payload C CXX)
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
if(NOT WIN32 OR NOT CMAKE_SIZEOF_VOID_P EQUAL 8 OR NOT MSVC)
  message(FATAL_ERROR "Catfood payload requires 64-bit MSVC")
endif()
find_package(Python3 COMPONENTS Interpreter REQUIRED)
add_library(catfood_lz4 STATIC third_party/lz4/lib/lz4.c third_party/lz4/lib/lz4hc.c third_party/lz4/lib/lz4frame.c third_party/lz4/lib/xxhash.c)
target_include_directories(catfood_lz4 PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}/third_party/lz4/lib")
target_compile_definitions(catfood_lz4 PRIVATE LZ4F_HEAPMODE=1)
set(ZSTD_BUILD_SHARED OFF CACHE BOOL "" FORCE)
set(ZSTD_BUILD_STATIC ON CACHE BOOL "" FORCE)
set(ZSTD_BUILD_PROGRAMS OFF CACHE BOOL "" FORCE)
set(ZSTD_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(ZSTD_BUILD_DICTBUILDER OFF CACHE BOOL "" FORCE)
set(ZSTD_LEGACY_SUPPORT OFF CACHE BOOL "" FORCE)
set(ZSTD_MULTITHREAD_SUPPORT OFF CACHE BOOL "" FORCE)
set(ZSTD_USE_STATIC_RUNTIME ON CACHE BOOL "" FORCE)
add_subdirectory(third_party/zstd/build/cmake "${CMAKE_CURRENT_BINARY_DIR}/zstd" EXCLUDE_FROM_ALL)
set(JAVA_HOME_HINT "$ENV{JAVA_HOME}" CACHE PATH "JDK with JNI headers")
find_path(JNI_INCLUDE jni.h HINTS "${JAVA_HOME_HINT}/include" "C:/Program Files/Eclipse Adoptium/jdk-17.0.20.101-hotspot/include" REQUIRED)
find_path(JNI_WIN32_INCLUDE jni_md.h HINTS "${JAVA_HOME_HINT}/include/win32" "C:/Program Files/Eclipse Adoptium/jdk-17.0.20.101-hotspot/include/win32" REQUIRED)
set(LUAJIT_BUILD "${CMAKE_CURRENT_BINARY_DIR}/luajit")
set(LUAJIT_LIBRARY "${LUAJIT_BUILD}/src/lua51.lib")
file(GLOB_RECURSE LUAJIT_SOURCES CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/third_party/LuaJIT/*")
add_custom_command(OUTPUT "${LUAJIT_LIBRARY}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/build_luajit.py"
    "${CMAKE_CURRENT_SOURCE_DIR}/third_party/LuaJIT" "${LUAJIT_BUILD}"
    "C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools"
  DEPENDS build_luajit.py ${LUAJIT_SOURCES} VERBATIM)
add_custom_target(catfood_luajit DEPENDS "${LUAJIT_LIBRARY}")
set(BOOTSTRAP_HEADER "${CMAKE_CURRENT_BINARY_DIR}/bootstrap_bytes.h")
get_filename_component(JDK_ROOT "${JNI_INCLUDE}" DIRECTORY)
find_program(CATFOOD_JAVAC javac HINTS "${JDK_ROOT}/bin" REQUIRED)
set(NBT_COPY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/nbt_copy_bytes.h")
add_custom_command(OUTPUT "${NBT_COPY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v28/NbtCopy.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v28/NbtCopy.class" "${NBT_COPY_HEADER}" catfood_nbt_copy
  DEPENDS java/catfood/runtime/v28/NbtCopy.java embed_bootstrap.py VERBATIM)
set(BLOCK_ENTITY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/block_entity_bytes.h")
add_custom_command(OUTPUT "${BLOCK_ENTITY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v28/BlockEntityQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v28/BlockEntityQuery.class" "${BLOCK_ENTITY_HEADER}" catfood_block_entity
  DEPENDS "${NBT_COPY_HEADER}" java/catfood/runtime/v28/BlockEntityQuery.java embed_bootstrap.py VERBATIM)
set(BLOCK_ENTITIES_HEADER "${CMAKE_CURRENT_BINARY_DIR}/block_entities_bytes.h")
add_custom_command(OUTPUT "${BLOCK_ENTITIES_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v29/BlockEntitiesQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v29/BlockEntitiesQuery.class" "${BLOCK_ENTITIES_HEADER}" catfood_block_entities
  DEPENDS "${BLOCK_ENTITY_HEADER}" java/catfood/runtime/v29/BlockEntitiesQuery.java embed_bootstrap.py VERBATIM)
set(ROTATION_ACTION_HEADER "${CMAKE_CURRENT_BINARY_DIR}/rotation_action_bytes.h")
add_custom_command(OUTPUT "${ROTATION_ACTION_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v33/RotationAction.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v33/RotationAction.class" "${ROTATION_ACTION_HEADER}" catfood_rotation_action
  DEPENDS java/catfood/runtime/v33/RotationAction.java embed_bootstrap.py VERBATIM)
set(TARGET_BLOCK_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/target_block_query_bytes.h")
add_custom_command(OUTPUT "${TARGET_BLOCK_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v48/TargetBlockQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v48/TargetBlockQuery.class" "${TARGET_BLOCK_QUERY_HEADER}" catfood_target_block_query
  DEPENDS java/catfood/runtime/v48/TargetBlockQuery.java embed_bootstrap.py VERBATIM)
set(ENVIRONMENT_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/environment_query_bytes.h")
add_custom_command(OUTPUT "${ENVIRONMENT_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v38/EnvironmentQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v38/EnvironmentQuery.class" "${ENVIRONMENT_QUERY_HEADER}" catfood_environment_query
  DEPENDS java/catfood/runtime/v38/EnvironmentQuery.java embed_bootstrap.py VERBATIM)
set(GUI_ACTION_HEADER "${CMAKE_CURRENT_BINARY_DIR}/gui_action_bytes.h")
add_custom_command(OUTPUT "${GUI_ACTION_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v41/GuiAction.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v41/GuiAction.class" "${GUI_ACTION_HEADER}" catfood_gui_action
  DEPENDS java/catfood/runtime/v41/GuiAction.java embed_bootstrap.py VERBATIM)
set(GUI_KEYS_HEADER "${CMAKE_CURRENT_BINARY_DIR}/gui_keys_bytes.h")
add_custom_command(OUTPUT "${GUI_KEYS_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v42/GuiKeyAction.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v42/GuiKeyAction.class" "${GUI_KEYS_HEADER}" catfood_gui_keys
  DEPENDS java/catfood/runtime/v42/GuiKeyAction.java embed_bootstrap.py VERBATIM)
set(CLIENT_SNAPSHOT_HEADER "${CMAKE_CURRENT_BINARY_DIR}/client_snapshot_bytes.h")
add_custom_command(OUTPUT "${CLIENT_SNAPSHOT_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v32/ClientSnapshotQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v32/ClientSnapshotQuery.class" "${CLIENT_SNAPSHOT_HEADER}" catfood_client_snapshot
  DEPENDS java/catfood/runtime/v32/ClientSnapshotQuery.java embed_bootstrap.py VERBATIM)
set(ITEM_NBT_HEADER "${CMAKE_CURRENT_BINARY_DIR}/item_nbt_bytes.h")
add_custom_command(OUTPUT "${ITEM_NBT_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v28/ItemNbtQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v28/ItemNbtQuery.class" "${ITEM_NBT_HEADER}" catfood_item_nbt
  DEPENDS "${NBT_COPY_HEADER}" java/catfood/runtime/v28/ItemNbtQuery.java embed_bootstrap.py VERBATIM)
set(PROJECTION_MATH_HEADER "${CMAKE_CURRENT_BINARY_DIR}/projection_math_bytes.h")
add_custom_command(OUTPUT "${PROJECTION_MATH_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v22/Projection.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v22/Projection.class" "${PROJECTION_MATH_HEADER}" catfood_projection_math
  DEPENDS  java/catfood/runtime/v22/Projection.java embed_bootstrap.py VERBATIM)
set(CAMERA_SNAPSHOT_HEADER "${CMAKE_CURRENT_BINARY_DIR}/camera_snapshot_bytes.h")
add_custom_command(OUTPUT "${CAMERA_SNAPSHOT_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v22/CameraSnapshot.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v22/CameraSnapshot.class" "${CAMERA_SNAPSHOT_HEADER}" catfood_camera_snapshot
  DEPENDS "${PROJECTION_MATH_HEADER}" java/catfood/runtime/v22/CameraSnapshot.java embed_bootstrap.py VERBATIM)
set(PROJECTION_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/projection_query_bytes.h")
add_custom_command(OUTPUT "${PROJECTION_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v24/ProjectionQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v24/ProjectionQuery.class" "${PROJECTION_QUERY_HEADER}" catfood_projection_query
  DEPENDS "${PROJECTION_MATH_HEADER}" "${CAMERA_SNAPSHOT_HEADER}" java/catfood/runtime/v24/ProjectionQuery.java embed_bootstrap.py VERBATIM)
set(INTERACTION_HEADER "${CMAKE_CURRENT_BINARY_DIR}/interaction_bytes.h")
add_custom_command(OUTPUT "${INTERACTION_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v18/Interaction.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v18/Interaction.class" "${INTERACTION_HEADER}" catfood_interaction
  DEPENDS java/catfood/runtime/v18/Interaction.java embed_bootstrap.py VERBATIM)
set(SCREEN_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/screen_query_bytes.h")
add_custom_command(OUTPUT "${SCREEN_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v40/ScreenQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v40/ScreenQuery.class" "${SCREEN_QUERY_HEADER}" catfood_screen_query
  DEPENDS java/catfood/runtime/v40/ScreenQuery.java embed_bootstrap.py VERBATIM)
set(CLIENT_TASK_HEADER "${CMAKE_CURRENT_BINARY_DIR}/client_task_bytes.h")
set(CLIENT_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/client_query_bytes.h")
set(MOB_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/mob_query_bytes.h")
set(MOB_SNAPSHOT_HEADER "${CMAKE_CURRENT_BINARY_DIR}/mob_snapshot_bytes.h")
set(EFFECTS_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/effects_query_bytes.h")
set(TARGET_ENTITY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/target_entity_bytes.h")
set(CONTAINER_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/container_query_bytes.h")
set(WORLD_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/world_query_bytes.h")
set(PLAYER_SNAPSHOT_HEADER "${CMAKE_CURRENT_BINARY_DIR}/player_snapshot_bytes.h")
set(CONTAINER_ACTION_HEADER "${CMAKE_CURRENT_BINARY_DIR}/container_action_bytes.h")
set(ITEM_IDENTITY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/item_identity_bytes.h")
add_custom_command(OUTPUT "${ITEM_IDENTITY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v25/ItemIdentity.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v25/ItemIdentity.class" "${ITEM_IDENTITY_HEADER}" catfood_item_identity
  DEPENDS java/catfood/runtime/v25/ItemIdentity.java embed_bootstrap.py VERBATIM)
set(ITEM_DATA_HEADER "${CMAKE_CURRENT_BINARY_DIR}/item_data_bytes.h")
add_custom_command(OUTPUT "${ITEM_DATA_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v25/ItemData.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v25/ItemData.class" "${ITEM_DATA_HEADER}" catfood_item_data
  DEPENDS "${ITEM_IDENTITY_HEADER}" java/catfood/runtime/v25/ItemData.java embed_bootstrap.py VERBATIM)
set(ENTITY_TYPES_HEADER "${CMAKE_CURRENT_BINARY_DIR}/entity_types_bytes.h")
set(LOCAL_PLAYER_HEADER "${CMAKE_CURRENT_BINARY_DIR}/local_player_bytes.h")
add_custom_command(OUTPUT "${LOCAL_PLAYER_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v27/LocalPlayerQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v27/LocalPlayerQuery.class" "${LOCAL_PLAYER_HEADER}" catfood_local_player
  DEPENDS "${ITEM_DATA_HEADER}" java/catfood/runtime/v27/LocalPlayerQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${ENTITY_TYPES_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v26/EntityTypes.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v26/EntityTypes.class" "${ENTITY_TYPES_HEADER}" catfood_entity_types
  DEPENDS java/catfood/runtime/v26/EntityTypes.java embed_bootstrap.py VERBATIM)
set(BLOCK_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/block_query_bytes.h")
add_custom_command(OUTPUT "${BLOCK_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v35/BlockQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v35/BlockQuery.class" "${BLOCK_QUERY_HEADER}" catfood_block_query
  DEPENDS "${ENTITY_TYPES_HEADER}" java/catfood/runtime/v35/BlockQuery.java embed_bootstrap.py VERBATIM)
set(BLOCKS_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/blocks_query_bytes.h")
add_custom_command(OUTPUT "${BLOCKS_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v43/BlocksQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v43/BlocksQuery.class" "${BLOCKS_QUERY_HEADER}" catfood_blocks_query
  DEPENDS "${BLOCK_QUERY_HEADER}" java/catfood/runtime/v43/BlocksQuery.java embed_bootstrap.py VERBATIM)
set(MORE_INTERACTION_HEADER "${CMAKE_CURRENT_BINARY_DIR}/more_interaction_bytes.h")
add_custom_command(OUTPUT "${MORE_INTERACTION_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v37/MoreInteraction.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v37/MoreInteraction.class" "${MORE_INTERACTION_HEADER}" catfood_more_interaction
  DEPENDS java/catfood/runtime/v37/MoreInteraction.java embed_bootstrap.py VERBATIM)
set(INVENTORY_SNAPSHOT_HEADER "${CMAKE_CURRENT_BINARY_DIR}/inventory_snapshot_bytes.h")
add_custom_command(OUTPUT "${INVENTORY_SNAPSHOT_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v25/InventorySnapshotQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v25/InventorySnapshotQuery.class" "${INVENTORY_SNAPSHOT_HEADER}" catfood_inventory_snapshot
  DEPENDS "${ITEM_DATA_HEADER}" java/catfood/runtime/v25/InventorySnapshotQuery.java embed_bootstrap.py VERBATIM)
set(CURSOR_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/cursor_query_bytes.h")
set(CONTAINER_CLOSE_HEADER "${CMAKE_CURRENT_BINARY_DIR}/container_close_bytes.h")
add_custom_command(OUTPUT "${CONTAINER_CLOSE_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v16/ContainerClose.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v16/ContainerClose.class" "${CONTAINER_CLOSE_HEADER}" catfood_container_close
  DEPENDS java/catfood/runtime/v16/ContainerClose.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${CURSOR_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    -cp "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v25/CursorQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v25/CursorQuery.class" "${CURSOR_QUERY_HEADER}" catfood_cursor_query
  DEPENDS "${ITEM_DATA_HEADER}" java/catfood/runtime/v25/CursorQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${CONTAINER_ACTION_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v14/ContainerAction.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v14/ContainerAction.class" "${CONTAINER_ACTION_HEADER}" catfood_container_action
  DEPENDS java/catfood/runtime/v14/ContainerAction.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${PLAYER_SNAPSHOT_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    -cp "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v26/PlayerSnapshotQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v26/PlayerSnapshotQuery.class" "${PLAYER_SNAPSHOT_HEADER}" catfood_player_snapshot
  DEPENDS "${ENTITY_TYPES_HEADER}" java/catfood/runtime/v26/PlayerSnapshotQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${WORLD_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v34/WorldQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v34/WorldQuery.class" "${WORLD_QUERY_HEADER}" catfood_world_query
  DEPENDS java/catfood/runtime/v34/WorldQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${CONTAINER_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    -cp "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v25/ContainerQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v25/ContainerQuery.class" "${CONTAINER_QUERY_HEADER}" catfood_container_query
  DEPENDS "${ITEM_DATA_HEADER}" java/catfood/runtime/v25/ContainerQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${TARGET_ENTITY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    -cp "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v48/TargetEntityQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v48/TargetEntityQuery.class" "${TARGET_ENTITY_HEADER}" catfood_target_entity
  DEPENDS "${ENTITY_TYPES_HEADER}" java/catfood/runtime/v48/TargetEntityQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${EFFECTS_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v34/EffectsQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v34/EffectsQuery.class" "${EFFECTS_QUERY_HEADER}" catfood_effects_query
  DEPENDS java/catfood/runtime/v34/EffectsQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${MOB_SNAPSHOT_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    -cp "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v26/MobSnapshotQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v26/MobSnapshotQuery.class" "${MOB_SNAPSHOT_HEADER}" catfood_mob_snapshot
  DEPENDS "${ENTITY_TYPES_HEADER}" java/catfood/runtime/v26/MobSnapshotQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${MOB_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    -cp "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v22/MobQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v22/MobQuery.class" "${MOB_QUERY_HEADER}" catfood_mob_query
  DEPENDS "${PROJECTION_MATH_HEADER}" "${CAMERA_SNAPSHOT_HEADER}" java/catfood/runtime/v22/MobQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${CLIENT_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v4/ClientQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v4/ClientQuery.class" "${CLIENT_QUERY_HEADER}" catfood_client_query
  DEPENDS java/catfood/runtime/v4/ClientQuery.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${CLIENT_TASK_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java"
    "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v3/ClientTask.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v3/ClientTask.class" "${CLIENT_TASK_HEADER}" catfood_client_task
  DEPENDS java/catfood/runtime/v3/ClientTask.java embed_bootstrap.py VERBATIM)
add_custom_command(OUTPUT "${BOOTSTRAP_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_SOURCE_DIR}/bootstrap.lua" "${BOOTSTRAP_HEADER}"
  DEPENDS bootstrap.lua embed_bootstrap.py VERBATIM)
set(NETWORK_HEADER "${CMAKE_CURRENT_BINARY_DIR}/network_bytes.h")
add_custom_command(OUTPUT "${NETWORK_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_SOURCE_DIR}/network.lua" "${NETWORK_HEADER}" catfood_network_lua
  DEPENDS network.lua embed_bootstrap.py VERBATIM)
set(WORKSPACE_HEADER "${CMAKE_CURRENT_BINARY_DIR}/workspace_bytes.h")
add_custom_command(OUTPUT "${WORKSPACE_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py"
    "${CMAKE_CURRENT_SOURCE_DIR}/workspace.lua" "${WORKSPACE_HEADER}" catfood_workspace_lua
  DEPENDS workspace.lua embed_bootstrap.py VERBATIM)
set(PACKET_BRIDGE_HEADER "${CMAKE_CURRENT_BINARY_DIR}/packet_bridge_bytes.h")
add_custom_command(OUTPUT "${PACKET_BRIDGE_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v44/PacketBridge.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v44/PacketBridge.class" "${PACKET_BRIDGE_HEADER}" catfood_packet_bridge
  DEPENDS java/catfood/runtime/v44/PacketBridge.java embed_bootstrap.py VERBATIM)
set(PACKETS_HEADER "${CMAKE_CURRENT_BINARY_DIR}/packets_bytes.h")
add_custom_command(OUTPUT "${PACKETS_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_SOURCE_DIR}/packets.lua" "${PACKETS_HEADER}" catfood_packets_lua
  DEPENDS packets.lua embed_bootstrap.py VERBATIM)
set(REGISTRY_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/registry_query_bytes.h")
add_custom_command(OUTPUT "${REGISTRY_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v45/RegistryQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v45/RegistryQuery.class" "${REGISTRY_QUERY_HEADER}" catfood_registry_query
  DEPENDS java/catfood/runtime/v45/RegistryQuery.java embed_bootstrap.py VERBATIM)
set(SOUND_BRIDGE_HEADER "${CMAKE_CURRENT_BINARY_DIR}/sound_bridge_bytes.h")
add_custom_command(OUTPUT "${SOUND_BRIDGE_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v45/SoundBridge.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v45/SoundBridge.class" "${SOUND_BRIDGE_HEADER}" catfood_sound_bridge
  DEPENDS "${REGISTRY_QUERY_HEADER}" java/catfood/runtime/v45/SoundBridge.java embed_bootstrap.py VERBATIM)
set(RESOURCES_HEADER "${CMAKE_CURRENT_BINARY_DIR}/resources_bytes.h")
add_custom_command(OUTPUT "${RESOURCES_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_SOURCE_DIR}/resources.lua" "${RESOURCES_HEADER}" catfood_resources_lua
  DEPENDS resources.lua embed_bootstrap.py VERBATIM)
set(INPUT_BRIDGE_HEADER "${CMAKE_CURRENT_BINARY_DIR}/input_bridge_bytes.h")
add_custom_command(OUTPUT "${INPUT_BRIDGE_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v46/InputBridge.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v46/InputBridge.class" "${INPUT_BRIDGE_HEADER}" catfood_input_bridge
  DEPENDS java/catfood/runtime/v46/InputBridge.java embed_bootstrap.py VERBATIM)
set(INPUT_HEADER "${CMAKE_CURRENT_BINARY_DIR}/input_bytes.h")
add_custom_command(OUTPUT "${INPUT_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_SOURCE_DIR}/input.lua" "${INPUT_HEADER}" catfood_input_lua
  DEPENDS input.lua embed_bootstrap.py VERBATIM)
set(SCOREBOARD_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/scoreboard_query_bytes.h")
add_custom_command(OUTPUT "${SCOREBOARD_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v47/ScoreboardQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v47/ScoreboardQuery.class" "${SCOREBOARD_QUERY_HEADER}" catfood_scoreboard_query
  DEPENDS java/catfood/runtime/v47/ScoreboardQuery.java embed_bootstrap.py VERBATIM)
set(CHAT_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/chat_query_bytes.h")
add_custom_command(OUTPUT "${CHAT_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v47/ChatQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v47/ChatQuery.class" "${CHAT_QUERY_HEADER}" catfood_chat_query
  DEPENDS java/catfood/runtime/v47/ChatQuery.java embed_bootstrap.py VERBATIM)
set(CONNECTION_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/connection_query_bytes.h")
add_custom_command(OUTPUT "${CONNECTION_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v48/ConnectionQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v48/ConnectionQuery.class" "${CONNECTION_QUERY_HEADER}" catfood_connection_query
  DEPENDS java/catfood/runtime/v48/ConnectionQuery.java embed_bootstrap.py VERBATIM)
set(RECIPE_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/recipe_query_bytes.h")
add_custom_command(OUTPUT "${RECIPE_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v49/RecipeQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v49/RecipeQuery.class" "${RECIPE_QUERY_HEADER}" catfood_recipe_query
  DEPENDS "${ITEM_DATA_HEADER}" java/catfood/runtime/v49/RecipeQuery.java embed_bootstrap.py VERBATIM)
set(WORLD_DATA_HEADER "${CMAKE_CURRENT_BINARY_DIR}/world_data_bytes.h")
add_custom_command(OUTPUT "${WORLD_DATA_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_SOURCE_DIR}/world_data.lua" "${WORLD_DATA_HEADER}" catfood_world_data_lua
  DEPENDS world_data.lua embed_bootstrap.py VERBATIM)
set(COMPRESSION_HEADER "${CMAKE_CURRENT_BINARY_DIR}/compression_bytes.h")
add_custom_command(OUTPUT "${COMPRESSION_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_SOURCE_DIR}/compression.lua" "${COMPRESSION_HEADER}" catfood_compression_lua
  DEPENDS compression.lua embed_bootstrap.py VERBATIM)
set(PLAYER_STATUS_BRIDGE_HEADER "${CMAKE_CURRENT_BINARY_DIR}/player_status_bridge_bytes.h")
add_custom_command(OUTPUT "${PLAYER_STATUS_BRIDGE_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v50/PlayerStatusBridge.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v50/PlayerStatusBridge.class" "${PLAYER_STATUS_BRIDGE_HEADER}" catfood_player_status_bridge
  DEPENDS "${EFFECTS_QUERY_HEADER}" java/catfood/runtime/v50/PlayerStatusBridge.java embed_bootstrap.py VERBATIM)
set(DISPLAY_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/display_query_bytes.h")
add_custom_command(OUTPUT "${DISPLAY_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v51/DisplayQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v51/DisplayQuery.class" "${DISPLAY_QUERY_HEADER}" catfood_display_query
  DEPENDS java/catfood/runtime/v51/DisplayQuery.java embed_bootstrap.py VERBATIM)
set(RAYCAST_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/raycast_query_bytes.h")
add_custom_command(OUTPUT "${RAYCAST_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v52/RaycastQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v52/RaycastQuery.class" "${RAYCAST_QUERY_HEADER}" catfood_raycast_query
  DEPENDS java/catfood/runtime/v52/RaycastQuery.java embed_bootstrap.py VERBATIM)
execute_process(COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/lwjgl_dependency.py" jar
  RESULT_VARIABLE LWJGL_RESULT OUTPUT_VARIABLE CATFOOD_LWJGL_JAR OUTPUT_STRIP_TRAILING_WHITESPACE)
if(NOT LWJGL_RESULT EQUAL 0)
  message(FATAL_ERROR "Item icon compilation requires LWJGL 2.9.3; set CATFOOD_LWJGL_JAR")
endif()
set(GUI_CAPTURE_HEADER "${CMAKE_CURRENT_BINARY_DIR}/gui_capture_bytes.h")
add_custom_command(OUTPUT "${GUI_CAPTURE_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CATFOOD_LWJGL_JAR}" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v54/GuiCapture.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v54/GuiCapture.class" "${GUI_CAPTURE_HEADER}" catfood_gui_capture
  DEPENDS java/catfood/runtime/v54/GuiCapture.java embed_bootstrap.py VERBATIM)
set(ITEM_ICON_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/item_icon_query_bytes.h")
add_custom_command(OUTPUT "${ITEM_ICON_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v54/ItemIconQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v54/ItemIconQuery.class" "${ITEM_ICON_QUERY_HEADER}" catfood_item_icon_query
  DEPENDS "${NBT_COPY_HEADER}" "${GUI_CAPTURE_HEADER}" java/catfood/runtime/v54/ItemIconQuery.java embed_bootstrap.py VERBATIM)
set(FONT_RESOURCES_HEADER "${CMAKE_CURRENT_BINARY_DIR}/font_resources_bytes.h")
add_custom_command(OUTPUT "${FONT_RESOURCES_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v54/FontResources.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v54/FontResources.class" "${FONT_RESOURCES_HEADER}" catfood_font_resources
  DEPENDS "${GUI_CAPTURE_HEADER}" java/catfood/runtime/v54/FontResources.java embed_bootstrap.py VERBATIM)
set(FONT_QUERY_HEADER "${CMAKE_CURRENT_BINARY_DIR}/font_query_bytes.h")
add_custom_command(OUTPUT "${FONT_QUERY_HEADER}"
  COMMAND "${CATFOOD_JAVAC}" --release 8 -cp "${CMAKE_CURRENT_BINARY_DIR}/java" -d "${CMAKE_CURRENT_BINARY_DIR}/java" "${CMAKE_CURRENT_SOURCE_DIR}/java/catfood/runtime/v54/FontQuery.java"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_BINARY_DIR}/java/catfood/runtime/v54/FontQuery.class" "${FONT_QUERY_HEADER}" catfood_font_query
  DEPENDS "${FONT_RESOURCES_HEADER}" java/catfood/runtime/v54/FontQuery.java embed_bootstrap.py VERBATIM)
set(EVENTS_HEADER "${CMAKE_CURRENT_BINARY_DIR}/events_bytes.h")
add_custom_command(OUTPUT "${EVENTS_HEADER}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/embed_bootstrap.py" "${CMAKE_CURRENT_SOURCE_DIR}/events.lua" "${EVENTS_HEADER}" catfood_events_lua
  DEPENDS events.lua embed_bootstrap.py VERBATIM)
add_library(catfood_payload SHARED payload.c network.c mob_overlay.c drawing.cpp tls.c unwind.c)
target_sources(catfood_payload PRIVATE
  "${BOOTSTRAP_HEADER}"
  "${NETWORK_HEADER}"
  "${WORKSPACE_HEADER}"
  "${PACKETS_HEADER}"
  "${REGISTRY_QUERY_HEADER}"
  "${SOUND_BRIDGE_HEADER}"
  "${RESOURCES_HEADER}"
  "${INPUT_BRIDGE_HEADER}"
  "${INPUT_HEADER}"
  "${SCOREBOARD_QUERY_HEADER}"
  "${CHAT_QUERY_HEADER}"
  "${CONNECTION_QUERY_HEADER}"
  "${RECIPE_QUERY_HEADER}"
  "${WORLD_DATA_HEADER}"
  "${COMPRESSION_HEADER}"
  "${PLAYER_STATUS_BRIDGE_HEADER}"
  "${DISPLAY_QUERY_HEADER}"
  "${RAYCAST_QUERY_HEADER}"
  "${ITEM_ICON_QUERY_HEADER}"
  "${GUI_CAPTURE_HEADER}"
  "${FONT_RESOURCES_HEADER}"
  "${FONT_QUERY_HEADER}"
  "${EVENTS_HEADER}"
  "${PACKET_BRIDGE_HEADER}"
  "${CLIENT_TASK_HEADER}"
  "${CLIENT_QUERY_HEADER}"
  "${MOB_QUERY_HEADER}"
  "${MOB_SNAPSHOT_HEADER}"
  "${EFFECTS_QUERY_HEADER}"
  "${TARGET_ENTITY_HEADER}"
  "${CONTAINER_QUERY_HEADER}"
  "${WORLD_QUERY_HEADER}"
  "${PLAYER_SNAPSHOT_HEADER}"
  "${CONTAINER_ACTION_HEADER}"
  "${CURSOR_QUERY_HEADER}"
  "${CONTAINER_CLOSE_HEADER}"
  "${ITEM_IDENTITY_HEADER}"
  "${INTERACTION_HEADER}"
  "${SCREEN_QUERY_HEADER}"
  "${ITEM_NBT_HEADER}"
  "${ENTITY_TYPES_HEADER}"
  "${MORE_INTERACTION_HEADER}"
  "${INVENTORY_SNAPSHOT_HEADER}"
  "${ITEM_DATA_HEADER}"
  "${PROJECTION_MATH_HEADER}"
  "${CAMERA_SNAPSHOT_HEADER}"
  "${PROJECTION_QUERY_HEADER}"
  "${LOCAL_PLAYER_HEADER}"
  "${CLIENT_SNAPSHOT_HEADER}"
  "${ROTATION_ACTION_HEADER}"
  "${BLOCK_QUERY_HEADER}"
  "${BLOCKS_QUERY_HEADER}"
  "${TARGET_BLOCK_QUERY_HEADER}"
  "${ENVIRONMENT_QUERY_HEADER}"
  "${GUI_ACTION_HEADER}"
  "${GUI_KEYS_HEADER}"
  "${NBT_COPY_HEADER}"
  "${BLOCK_ENTITY_HEADER}"
  "${BLOCK_ENTITIES_HEADER}"
)
add_dependencies(catfood_payload catfood_luajit)

target_include_directories(catfood_payload PRIVATE "${CMAKE_CURRENT_BINARY_DIR}" "${LUAJIT_BUILD}/src" "${JNI_INCLUDE}" "${JNI_WIN32_INCLUDE}")
target_link_libraries(catfood_payload PRIVATE "${LUAJIT_LIBRARY}" catfood_lz4 libzstd_static bcrypt user32 gdi32 gdiplus winhttp ws2_32)
target_compile_features(catfood_payload PRIVATE c_std_11)
set_target_properties(catfood_payload PROPERTIES OUTPUT_NAME "catfood")
add_executable(catfood_mob_overlay_test EXCLUDE_FROM_ALL tests/mob_overlay_test.c mob_overlay.c drawing.cpp tls.c)
target_link_libraries(catfood_mob_overlay_test PRIVATE user32 gdi32 gdiplus)
