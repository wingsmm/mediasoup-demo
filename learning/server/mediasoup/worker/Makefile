#
# mediasoup-worker 的 Makefile 任务  
#  
# 注意：此 Makefile 是 pip invoke 命令的代理（参见 tasks.py）。  
#


PYTHON ?= $(shell command -v python3 2> /dev/null || echo python)
PIP_INVOKE_DIR = $(shell pwd)/pip_invoke

# 指示 Python 在哪里查找 invoke 模块。
ifeq ($(OS),Windows_NT)
	export PYTHONPATH := $(PIP_INVOKE_DIR);${PYTHONPATH}
else
	export PYTHONPATH := $(PIP_INVOKE_DIR):${PYTHONPATH}
endif

.PHONY:	\
	default \
	invoke \
	meson-ninja \
	setup \
	clean \
	clean-build \
	clean-pip \
	clean-subprojects \
	clean-all \
	update-wrap-file \
	mediasoup-worker \
	libmediasoup-worker \
	flatc \
	xcode \
	lint \
	format \
	test \
	test-asan \
	tidy \
	fuzzer \
	fuzzer-run-all \
	docker \
	docker-run \
	docker-alpine \
	docker-alpine-run

default: mediasoup-worker
	# 默认任务，执行 mediasoup-worker 任务 
	
invoke:
ifeq ($(wildcard $(PIP_INVOKE_DIR)),)
	# 如果 pip_invoke 目录不存在，则安装 invoke 到自定义位置，避免依赖系统级安装  
	"$(PYTHON)" -m pip install --upgrade --no-user --target "$(PIP_INVOKE_DIR)" invoke
endif

meson-ninja: invoke
	# 安装 meson 和 ninja，以及更新 Python pip 和 setuptools 包  
	"$(PYTHON)" -m invoke meson-ninja

setup: invoke
	# 运行 meson setup 命令进行项目设置  
	"$(PYTHON)" -m invoke setup

clean: invoke
	# 清理项目  
	"$(PYTHON)" -m invoke clean

clean-build: invoke
	# 清理构建目录  
	"$(PYTHON)" -m invoke clean-build

clean-pip: invoke
	# 清理 pip 安装的本地设置  
	"$(PYTHON)" -m invoke clean-pip

clean-subprojects: invoke
	# 清理 meson 子项目  
	"$(PYTHON)" -m invoke clean-subprojects

clean-all: invoke
	# 清理所有安装/构建的产物  
	"$(PYTHON)" -m invoke clean-all

# It requires the SUBPROJECT environment variable.
update-wrap-file: invoke
	# 更新子项目的 wrap 文件（需要 SUBPROJECT 环境变量）  
	"$(PYTHON)" -m invoke subprojects $(SUBPROJECT)

mediasoup-worker: invoke
	# 编译 mediasoup-worker 二进制文件  
	"$(PYTHON)" -m invoke mediasoup-worker

libmediasoup-worker: invoke
	# 编译 libmediasoup-worker 库  
	"$(PYTHON)" -m invoke libmediasoup-worker

flatc: invoke
	# 编译 FlatBuffers FBS 文件  
	"$(PYTHON)" -m invoke flatc

xcode: invoke
	# 设置 Xcode 项目  
	"$(PYTHON)" -m invoke xcode

lint: invoke
	# 对源代码进行 lint 检查  
	"$(PYTHON)" -m invoke lint

format: invoke
	# 根据 lint 规则格式化源代码  
	"$(PYTHON)" -m invoke format

test: invoke
	# 运行 worker 测试  
	"$(PYTHON)" -m invoke test

test-asan: invoke
	# 使用 Address Sanitizer 运行 worker 测试  
	"$(PYTHON)" -m invoke test-asan

tidy: invoke
	# 使用 clang-tidy 进行 C++ 检查  
	"$(PYTHON)" -m invoke tidy

fuzzer: invoke
	# 构建 mediasoup-worker-fuzzer 二进制文件（使用 libFuzzer）  
	"$(PYTHON)" -m invoke fuzzer

fuzzer-run-all: invoke
	# 运行所有 fuzzer 案例  
	"$(PYTHON)" -m invoke fuzzer-run-all

docker: invoke
	# 构建 Linux Ubuntu Docker 镜像（具有 fuzzer 功能的 clang++）  
	"$(PYTHON)" -m invoke docker

docker-run: invoke
	# 运行 Ubuntu Docker 镜像的容器  
	"$(PYTHON)" -m invoke docker-run

docker-alpine: invoke
	# 构建 Linux Alpine Docker 镜像  
	"$(PYTHON)" -m invoke docker-alpine

docker-alpine-run: invoke
	# 运行 Alpine Docker 镜像的容器  
	"$(PYTHON)" -m invoke docker-alpine-run
