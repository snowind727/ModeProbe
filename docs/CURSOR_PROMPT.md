# Cursor (Grok 4.7 High) 执行提示词指南

在 Cursor 中打开 `/Users/cdf/Documents/code/web/model-probe` 目录，切换到 **Agent 模式**并选择 **Grok 4.7 High**，直接复制下方提示词发送即可开始全自动构建。

---

## 一键完整实现 Prompt（直接复制给 Cursor）

```markdown
请仔细完整阅读 @docs/DESIGN.md ，并查看 @cases/builtin/ 目录下已经预置好的 12 个测试 Case JSON 文件。

请严格按照 @docs/DESIGN.md 中的技术栈选型、目录结构、数据契约（shared/types.ts）、后端核心防坑细节、前端三大视图及最终验收清单，从零完整实现整个 ModelProbe（模型探针）项目。

执行时请严格遵守以下约束：
1. 【保护预置资产】：严禁删除、覆盖或简化 `docs/DESIGN.md` 以及 `cases/builtin/*.json` 里的全部 12 个内置测试用例文件！后端启动时直接扫描加载它们。
2. 【前后端分离但单仓一键启动】：
   - 保持 `client/`（React + Vite + TypeScript + Tailwind CSS）、`server/`（Express + TypeScript + tsx）和 `shared/types.ts` 清晰分离；
   - 根目录配置 npm workspaces 与 `concurrently`，确保在根目录执行 `npm install` 后，`npm run dev` 一条命令同时启动前后端，且 `npm run build && npm start` 支持生产单端口运行。
   - Vite 的 `/api` 代理必须确保 `text/event-stream` SSE 流式响应实时透传不缓冲。
3. 【核心后端细节一步到位】：
   - 实现高精度流式测速（严格区分 TTFT 首字延迟与 Decode 纯吐字速度 Tokens/s）；
   - 实现 `stream_options: { include_usage: true }` 400 自动降级重试及无 usage 时的本地 Token 估算兜底，绝不出现 NaN；
   - 实现兼容 `delta.reasoning_content` 与跨 chunk `<think>...</think>` 的流式状态机，且所有断言校验一律针对剥离思考后的干净正文执行；
   - 实现流式 `delta.tool_calls` 按 index 分片累加与 JSON 参数解析校验；
   - 完整支持 `parallel`（同屏并发赛跑）与 `sequential`（本地模型串行防抢显存）两种调度模式，以及 `warmup`（显存预热剔除冷启动）和 `repeatCount`（1次 / 3次取均值）；
   - 完整实现全部 10 种确定性断言规则（含 `json_path_equals` 对 `null`/`false` 严格匹配，以及 `tool_args_match` 对基础类型数组忽略顺序比较）。
4. 【前端交互与颜值要求】：
   - 采用高质感深色极客工作台界面，排版紧凑清晰，非常适合评测截图发公众号；
   - 完整实现评测台（单题多模型流式同屏擂台 + 多题批量跑测矩阵）、用例库（分类筛选、内置用例克隆、可视化新建/编辑自定义用例与断言规则、Tools JSON 编辑）、模型配置（预设一键填入、`/api/models/discover` 拉取模型勾选导入、API Key 脱敏保护、连通性 Ping）、历史跑测回放抽屉；
   - 实装一键导出高清对比 PNG 长图（`html-to-image`）与一键复制 Markdown 评测汇总表。
5. 【自检闭环】：
   - 代码全部写完后，请自行运行 `npm install`、`npm run build`，并启动后端对 `/api/cases`、`/api/models` 及断言引擎逻辑做自动化冒烟验证，确保对照 @docs/DESIGN.md 第七章的 8 条验收清单全部零错误通过后再结束任务。
```

---

## 补充说明（如果中途上下文较长需要分步推进）

如果单次对话中途中断，只需新开对话或继续输入：
> 请对照 `@docs/DESIGN.md` 第七章的「最终验收标准清单」，检查当前已完成的代码还有哪些缺失或未编译通过的地方，继续补全并完成构建测试验证。
