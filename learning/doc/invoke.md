# Invoke 任务说明

`invoke` 是一个用于自动化任务执行的 Python 工具，常用于替代传统的 Makefile。在 `mediasoup-worker` 项目中，`invoke` 被用于管理各种构建、测试、清理等任务。以下是对可用任务的汇总说明。

## 可用任务

### 构建与清理

- **clean**: 清理安装目录，移除已安装的构建产物。
- **clean-all**: 清理所有 meson 子项目以及已安装或构建的所有文件。
- **clean-build**: 清理构建目录，移除构建过程中生成的所有文件。
- **clean-pip**: 清理本地的 pip 设置，移除通过 pip 安装的库或工具。
- **clean-subprojects**: 清理 meson 子项目，移除子项目的构建产物。
- **mediasoup-worker**: 编译 `mediasoup-worker` 二进制文件，这是默认任务。
- **libmediasoup-worker**: 编译 `libmediasoup-worker` 库。

### Docker 镜像构建与运行

- **docker**: 构建一个具有模糊测试能力的 clang++ 的 Linux Ubuntu Docker 镜像。
- **docker-alpine**: 构建一个 Linux Alpine Docker 镜像。
- **docker-alpine-run**: 运行通过 `docker-alpine` 任务创建的 Alpine Docker 镜像的容器。
- **docker-run**: 运行通过 `docker` 任务创建的 Ubuntu Docker 镜像的容器。

### 代码处理

- **flatc**: 编译 FlatBuffers FBS 文件。
- **format**: 根据 lint 规则格式化源代码，保持代码风格的一致性。
- **lint**: 对源代码进行 lint 检查，发现潜在的代码问题或不符合编码规范的地方。

### 测试与模糊测试

- **test**: 运行 worker 测试，确保代码的功能正确性。
- **test-asan**: 使用 Address Sanitizer 运行 worker 测试，以检测内存泄漏等问题。
- **fuzzer**: 构建 `mediasoup-worker-fuzzer` 二进制文件，用于模糊测试。
- **fuzzer-run-all**: 运行所有模糊测试案例，检测潜在的安全漏洞或程序崩溃问题。

### 项目设置与工具安装

- **meson-ninja**: 安装 meson 和 ninja 构建工具，并更新 Python pip 和 setuptools 包。
- **setup**: 运行 meson setup 命令进行项目设置，初始化构建环境。
- **update-wrap-file**: 更新子项目的 wrap 文件，用于管理子项目的依赖关系。
- **xcode**: 设置 Xcode 项目，生成 Xcode 可用的项目文件。

## 使用说明

1. **安装 invoke**: 确保你的系统中已经安装了 Python 和 pip，然后通过 pip 安装 invoke。

   ```bash
   pip install invoke
   ```

2. **运行任务**: 导航到包含 `tasks.py` 文件的目录，然后运行 `invoke` 命令并指定要执行的任务。

   ```bash
   invoke [任务名]
   ```

   例如，要编译 `mediasoup-worker` 二进制文件，可以运行：

   ```bash
   invoke mediasoup-worker
   ```

3. **查看所有任务**: 运行 `invoke --list` 命令可以查看所有可用的任务及其简要说明。

通过这些任务，你可以方便地管理 `mediasoup-worker` 项目的构建、测试、清理等流程。
