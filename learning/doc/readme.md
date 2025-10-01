# MediaSoup 库说明

## 目录结构

本目录包含了 MediaSoup 库的主要 JavaScript 文件。这些文件提供了与 C++ 部分进行交互的接口，并处理了与 WebRTC 相关的各种功能。

### 文件列表

详细文件列表可以在 [index.md](index.md) 中查看。

## npm脚本说明

例如，在`package.json`中，与worker相关的npm脚本可能如下所示：

```json
"scripts": {
  "worker:build": "webpack --config webpack.worker.config.js",
  "worker:prebuild": "rimraf dist/worker && npm install --only=prod",
  "lint:worker": "eslint src/worker/*.ts",
  "format:worker": "prettier --write src/worker/*.ts"
}
```

### 使用说明

详细使用说明可以在 [npm.md](npm.md) 中查看。
