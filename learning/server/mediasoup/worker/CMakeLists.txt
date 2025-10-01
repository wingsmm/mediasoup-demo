cmake_minimum_required(VERSION 3.10)  
project(mediasoup-worker VERSION 1.0 LANGUAGES CXX)  
  
# TODO: --- 有时间完成
# 设置编译器选项  
set(CMAKE_CXX_STANDARD 17)  
set(CMAKE_CXX_STANDARD_REQUIRED ON)  
set(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS} -Wall")  
  
# 根据主机架构设置大小端标志  
if(CMAKE_SYSTEM_PROCESSOR MATCHES ".*64$")  
  execute_process(COMMAND uname -m OUTPUT_VARIABLE ARCHITECTURE)  
  string(TOLOWER ${ARCHITECTURE} ARCHITECTURE)  
  if(ARCHITECTURE MATCHES "x86_64")  
    add_compile_definitions(MS_LITTLE_ENDIAN)  
  elseif(ARCHITECTURE MATCHES "ppc64le")  
    add_compile_definitions(MS_LITTLE_ENDIAN)  
  else()  
    add_compile_definitions(MS_BIG_ENDIAN)  
  endif()  
endif()  
  
# Windows 特定的编译器选项  
if(WIN32)  
  add_compile_definitions(  
    NOMINMAX  
    WIN32_LEAN_AND_MEAN  
    _CRT_SECURE_NO_WARNINGS  
    _SCL_SECURE_NO_WARNINGS  
    _ENABLE_EXTENDED_ALIGNED_STORAGE  
  )  
endif()  
  
# 根据选项设置编译器标志  
option(MS_LOG_TRACE "Enable trace logging" OFF)  
option(MS_LOG_FILE_LINE "Enable file and line logging" OFF)  
option(MS_RTC_LOGGER_RTP "Enable RTP logger" OFF)  
  
if(MS_LOG_TRACE)  
  add_compile_definitions(MS_LOG_TRACE)  
endif()  
  
if(MS_LOG_FILE_LINE)  
  add_compile_definitions(MS_LOG_FILE_LINE)  
endif()  
  
if(MS_RTC_LOGGER_RTP)  
  add_compile_definitions(MS_RTC_LOGGER_RTP)  
endif()  
  
# 设置源代码文件列表  
set(COMMON_SOURCES  
  # ... 列出所有源文件，这里省略 ...  
)  
  
# 查找依赖项（这里假设它们可以通过 find_package 找到）  
find_package(OpenSSL REQUIRED)  
find_package(libuv REQUIRED)  
find_package(libsrtp2 REQUIRED)  
find_package(usrsctp REQUIRED)  
find_package(absl REQUIRED)  
find_package(Catch2 REQUIRED)  
find_package(flatbuffers REQUIRED)  
# 可能需要添加其他 find_package 调用以查找其他依赖项  
  
# 添加包含目录  
include_directories(  
  ${PROJECT_SOURCE_DIR}/include  
  ${PROJECT_SOURCE_DIR}/fbs  
  # ... 其他必要的包含目录 ...  
)  
  
# 为 Windows 添加 wingetopt（如果需要）  
if(WIN32)  
  # 这里可能需要自定义查找 wingetopt 的逻辑，或者将其包含为子目录  
  # add_subdirectory(path/to/wingetopt)  
  # 或者使用 find_package(wingetopt REQUIRED) 如果可用  
endif()  
  
# 对于 Linux 和 liburing 的支持（如果需要）  
if(NOT WIN32 AND NOT MS_DISABLE_LIBURING)  
  # 这里可能需要自定义查找 liburing 的逻辑，或者将其包含为子目录  
  # add_subdirectory(path/to/liburing)  
  # 或者使用 find_package(liburing REQUIRED) 如果可用  
  # ... 添加 liburing 相关的编译器标志和源文件 ...  
endif()  
  
# 添加库  
add_library(libmediasoup-worker STATIC ${COMMON_SOURCES})  
target_link_libraries(libmediasoup-worker  
  OpenSSL::SSL  
  OpenSSL::Crypto  
  libuv::libuv  
  libsrtp2::libsrtp2  
  usrsctp::usrsctp  
  absl::absl_container  
  flatbuffers::flatbuffers  
  # ... 其他链接的库 ...  
)  
  
# 添加可执行文件  
add_executable(mediasoup-worker src/main.cpp)  
target_link_libraries(mediasoup-worker libmediasoup-worker)  
target_compile_definitions(mediasoup-worker PRIVATE MS_EXECUTABLE)  
  
# 添加测试  
enable_testing()  
add_executable(mediasoup-worker-test ${COMMON_SOURCES} ${TEST_SOURCES})  
target_link_libraries(mediasoup-worker-test libmediasoup-worker Catch2::Catch2)  
target_compile_definitions(mediasoup-worker-test PRIVATE MS_LOG_STD MS_TEST)  
add_test(NAME mediasoup-worker-test COMMAND mediasoup-worker-test)  
  
# ASan 测试  
add_executable(mediasoup-worker-test-asan ${COMMON_SOURCES} ${TEST_SOURCES})  
target_link_libraries(mediasoup-worker-test-asan libmediasoup-worker Catch2::Catch2)  
target_compile_options(mediasoup-worker-test-asan PRIVATE -fsanitize=address)  
target_link_options(mediasoup-worker-test-asan PRIVATE -fsanitize=address)  
target_compile_definitions(mediasoup-worker-test-asan PRIVATE MS_LOG_STD MS_TEST)  
add_test(NAME mediasoup-worker-test-asan COMMAND mediasoup-worker-test-asan)  
  
# Fuzzer  
add_executable(mediasoup-worker-fuzzer ${FUZZER_SOURCES})  
target_link_libraries(mediasoup-worker-fuzzer libmediasoup-worker)  
target_compile_options(mediasoup-worker-fuzzer PRIVATE -g -O0 -fsanitize=address,fuzzer)  
target_link_options(mediasoup-worker-fuzzer PRIVATE -fsanitize=address,fuzzer)  
target_compile_definitions(mediasoup-worker-fuzzer PRIVATE MS_LOG_STD)  
# 注意：Fuzzer 通常不是通过 add_test 添加的，而是作为外部工具运行