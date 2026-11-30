# ModelProbe（模型探针）

本地运行的大模型测速与实战效果对比工作台。默认接入本机 oMLX（`http://127.0.0.1:8000/v1`）和 Strata（`http://127.0.0.1:47831/v1`），其它 OpenAI 兼容接口用自定义地址。API Key 只写在本机 `data/models.local.json`，不会进入 Git。

## 快速开始

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:3456 。这是同一个进程：页面和 `/api` 都由它提供。`client/` 与 `server/` 仍然分开，浏览器只能拿到前端资源和接口数据，拿不到 `server/`、`data/`、`cases/` 里的文件。

生产模式：

```bash
npm run build
npm start
```

同样打开 http://127.0.0.1:3456 。这时发出去的是构建后的前端资源。

需要 Node.js 20 或更高版本。

## 作为 DeepSeek Harness 插件

装进 DSH 之后，左侧边栏会出现「模型探针」。页面和接口都挂在 DSH 自己的服务上，不用再单独执行 `npm run dev`。

1. 在这个目录执行一次 `npm install` 和 `npm run build`。
2. 打开 DSH → 插件管理 → 安装本地插件，选择本目录（不是压缩包）。
3. 如果侧边栏没有出现，退出 DSH 再打开。

模型服务（oMLX、Strata）仍然要自己开着。单独启动的 `npm run dev` 可以继续用来改界面。

## 内置评测集

`cases/builtin/` 提供 12 道只读用例，覆盖稳态吐字、长文预填充、多约束指令、中文去 AI 味、防幻觉提取、工具调用、算账和本地编程。网页里可以克隆后改成自己的业务题，自定义用例保存在 `cases/custom/`。

## 测本地模型

一台机器上同时测两个本地模型时，请用「串行独立测速」，并打开「显存预热」。并发会让推理服务来回换模型，TTFT 和 Tokens/s 都会失真。
