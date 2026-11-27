# ModelProbe（模型探针）完整方案设计与验收说明书

> **文档定位**：本文档既是项目作者长期维护的产品与架构设计蓝图，也是交付给 AI 编码代理（Cursor Grok 4.7 High）进行工程实现的唯一权威技术规范，同时作为最终验收的逐项核对标准。

---

## 一、 项目背景与核心原则

### 1.1 项目定位
**ModelProbe（模型探针）** 是一款**纯本地运行、零数据库依赖、开箱即用**的大模型测速与实战效果对比工作台。主要面向 AI 应用研究者、本地模型玩家（Ollama / LM Studio / vLLM / MLX）以及科技内容创作者：
- **对创作者/博主**：是日常评测新模型、测试不同量化版本（FP16 vs Q8 vs Q4）智商损耗、检验 Agent 工具调用稳定性，并一键导出高清对比图或 Markdown 表格的私人导播台；内置的 `cases/builtin/` 测试集随 Git 仓库持续沉淀更新。
- **对开发者/读者**：克隆仓库后本地一键启动，自由接入云端 OpenAI 兼容 API 或本机推理服务，API Key 100% 留存在本机，支持可视化添加个人业务测试 Case。

### 1.2 四条架构铁律
1. **严格前后端分离 + 单项目一键启动**：代码物理隔离为 `client/`（React 前端）与 `server/`（Node.js 后端）以及 `shared/`（共享 TypeScript 类型定义），但在同一仓库内通过根级 `package.json`（npm workspaces + `concurrently`）统一安装与一键并行启动。
2. **零外部数据库依赖**：绝不引入 MySQL / PostgreSQL / MongoDB / Redis。所有模型配置、内置/自定义 Case、历史跑测快照均采用结构化本地 JSON 文件存储，保证任何用户 `npm install && npm run dev` 零环境门槛跑通。
3. **统一 OpenAI 兼容协议代理**：所有大模型请求全部由 Node.js `server` 端发起并转推标准 SSE 流给前端，彻底规避浏览器跨域（CORS）限制，并在服务端利用高精度计时器（`performance.now()`）精确采集首字延迟（TTFT）与纯生成吐字速度（Decode Tokens/s）。
4. **隐私与开源安全红线**：用户的 API Key 仅保存在被 `.gitignore` 严格忽略的本地文件（`data/models.local.json`）中，绝不能提交进 Git 仓库。

---

## 二、 技术栈选型与目录结构

### 2.1 技术栈清单
| 层级 | 选型 | 说明 |
| :--- | :--- | :--- |
| **运行环境** | Node.js `>= 20` + npm workspaces | 利用 Node 20+ 原生 `fetch` 与 Web Streams 处理流式响应 |
| **前端 (`client/`)** | React 19 + TypeScript + Vite + Tailwind CSS | 单页应用（SPA），极客清爽暗黑/浅色双主题或现代深色工作台风格 |
| **前端核心库** | `lucide-react`（图标）、`react-markdown` + `remark-gfm`（回答渲染）、`html-to-image`（一键导出对比长图） | 保持依赖精简稳定，不引入臃肿 UI 组件库 |
| **后端 (`server/`)** | Express 4/5 + TypeScript + `tsx` | 提供 REST API + `POST` 流式 SSE 推送接口；生产模式下静态托管 `client/dist` |
| **共享层 (`shared/`)** | 纯 TypeScript 接口定义 (`types.ts`) | 前后端共用同一套类型契约，杜绝字段拼写不一致 |

### 2.2 标准工程目录树
```text
model-probe/
├── package.json                 # 根配置：workspaces: ["client", "server"]，统一 dev / build / start 脚本
├── tsconfig.base.json           # 基础 TS 配置（配置 @shared/* 路径映射或相对引用）
├── .gitignore                   # 必须忽略 node_modules, dist, data/models.local.json, data/runs/, .env
├── README.md                    # 项目介绍、快速启动指南、内置评测集说明
├── docs/
│   ├── DESIGN.md                # 本方案设计说明书（请勿删除或覆盖）
│   └── CURSOR_PROMPT.md         # AI 编码执行提示词指南
├── cases/
│   ├── builtin/                 # 【已预置 12 个精品 JSON 文件】官方内置只读测试集（严禁覆盖或删减！）
│   │   ├── speed-01-decode-steady.json
│   │   ├── speed-02-long-prefill-ttft.json
│   │   ├── inst-01-five-constraints.json
│   │   ├── inst-02-pure-csv-no-chatter.json
│   │   ├── zh-01-de-ai-rewrite.json
│   │   ├── zh-02-subtext-comprehension.json
│   │   ├── extract-01-ocr-anti-hallucination.json
│   │   ├── agent-01-tool-selection.json
│   │   ├── agent-02-missing-param-restraint.json
│   │   ├── agent-03-parallel-tool-calls.json
│   │   ├── logic-01-gpu-billing-trap.json
│   │   └── code-01-async-concurrency-fix.json
│   └── custom/                  # 用户在网页端自建的 Case 存放目录（保留 .gitkeep）
├── data/
│   ├── models.example.json      # 示例模型配置模板（不含真实 Key，首次启动若无 local 文件可自动拷贝初始化）
│   ├── models.local.json        # 【Git 忽略】用户本地真实模型与 API Key 存储
│   └── runs/                    # 【Git 忽略】每次评测生成的历史结果 JSON 快照
├── shared/
│   └── types.ts                 # 前后端共享的核心数据结构定义
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts             # Express 入口（默认端口 3456，支持 PORT 环境变量）
│       ├── routes/
│       │   ├── models.ts        # 模型增删改查、连通性测试、/v1/models 自动发现
│       │   ├── cases.ts         # 读取 builtin + custom 用例、自建用例增删改、克隆内置用例
│       │   └── runs.ts          # 核心流式评测执行 SSE 接口 + 历史记录查询/删除
│       └── services/
│           ├── llmRunner.ts     # OpenAI 兼容 SSE 流解析、高精度测速、<think> 状态机、tool_calls 拼接
│           ├── assertions.ts    # 10 种确定性规则自动判分引擎
│           └── storage.ts       # 原子化本地 JSON 文件读写封装
└── client/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts           # 默认端口 5173，配置 /api 代理至 http://127.0.0.1:3456（关闭 SSE 缓冲）
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx              # 顶部/侧边导航：评测台（Arena）、用例库（Cases）、模型配置（Models）、历史抽屉
        ├── api/                 # 封装 REST 请求与 fetch + ReadableStream SSE 消费器
        ├── pages/
        │   ├── ArenaPage.tsx    # 核心评测台（支持单题多模型同屏精看 & 多题多模型批量矩阵两种子模式）
        │   ├── CasesPage.tsx    # 用例浏览、分类筛选、新建/编辑/克隆弹窗
        │   └── ModelsPage.tsx   # 模型管理、预设快捷填入、一键拉取本机模型列表、连通性测速
        └── components/
            ├── ModelRunCard.tsx # 单个模型的实时流式输出卡片（指标条、思考折叠、MD/Raw切换、工具调用卡、断言明细）
            ├── ExportToolbar.tsx# 一键导出 PNG 对比长图 & 一键复制 Markdown 评测汇总表
            └── HistoryDrawer.tsx# 历史跑测快照回放列表
```

### 2.3 一键启动脚本规范（根 `package.json`）
- `npm run dev`：使用 `concurrently` 同时启动 `server`（`tsx watch src/index.ts`，监听 `3456`）与 `client`（`vite`，监听 `5173`）。
- `npm run build`：依次构建 `client`（输出至 `client/dist`）和编译检查 `server`（`tsc --noEmit` 或编译至 `server/dist`）。
- `npm start`：启动生产模式 `server`，当检测到 `client/dist` 存在时自动挂载静态资源与 SPA 路由兜底，用户直接访问 `http://localhost:3456` 即可完整使用。

---

## 三、 核心数据契约（`shared/types.ts`）

前后端实现必须严格对齐以下数据结构（**尤其注意 `TestCase` 必须与 `cases/builtin/*.json` 现有文件 100% 兼容**）：

```ts
// 1. 模型配置
export type ProviderPreset =
  | "ollama"      // 默认 BaseURL: http://127.0.0.1:11434/v1 （无需 Key，可填 ollama）
  | "lmstudio"    // 默认 BaseURL: http://127.0.0.1:1234/v1
  | "vllm"        // 默认 BaseURL: http://127.0.0.1:8000/v1
  | "deepseek"    // 默认 BaseURL: https://api.deepseek.com/v1
  | "siliconflow" // 默认 BaseURL: https://api.siliconflow.cn/v1
  | "openrouter"  // 默认 BaseURL: https://openrouter.ai/api/v1
  | "dashscope"   // 默认 BaseURL: https://dashscope.aliyuncs.com/compatible-mode/v1
  | "custom";

export interface ModelConfig {
  id: string;
  name: string;             // 展示别名，如 "Qwen3-14B (本地 Q4_K_M)"
  preset: ProviderPreset;
  isLocal: boolean;         // 标记是否为本地部署模型（用于提示串行测速与预热）
  baseUrl: string;          // 如 "http://127.0.0.1:11434/v1"
  apiKey?: string;          // 后端返回前端列表时脱敏为 "sk-****1234"，另附 hasApiKey: boolean
  modelId: string;          // 实际传给接口的 model 字段，如 "qwen2.5:14b-instruct-q4_K_M"
  tags?: string[];          // 如 ["16G显存", "Q4_K_M"]
  defaultParams?: {
    temperature?: number;
    maxTokens?: number;
    timeoutSec?: number;    // 默认 180 秒（照顾本地长上下文慢速推理）
  };
  createdAt: string;
}

// 2. 测试用例与确定性断言（与 cases/builtin/*.json 严格一致）
export type CaseCategory =
  | "speed"        // 极限测速与长文预填充
  | "instruction"  // 多约束指令遵循（量化照妖镜）
  | "chinese"      // 中文母语感与去 AI 味
  | "extraction"   // 脏数据提取与防幻觉
  | "agent"        // Agent 工具调用与参数边界
  | "logic"        // 反背题原创逻辑与算账
  | "coding";      // 本地编程助手实战

export type AssertionType =
  | "json_valid"
  | "json_path_equals"
  | "length_between"
  | "contains_all"
  | "contains_any"
  | "not_contains"
  | "regex_match"
  | "tool_called"
  | "tool_args_match"
  | "no_tool_called";

export interface AssertionRule {
  type: AssertionType;
  description: string;
  allowCodeFence?: boolean; // 用于 json_valid / json_path_equals，默认 false（严格纯 JSON）
  min?: number;
  max?: number;
  values?: string[];
  path?: string;            // 点号路径，如 "invoice_code" 或 "items.0.name"
  expected?: unknown;
  pattern?: string;
  flags?: string;
  toolName?: string;
  expectedArgs?: Record<string, unknown>;
}

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface TestCase {
  id: string;
  title: string;
  category: CaseCategory;
  tags: string[];
  difficulty: "easy" | "medium" | "hard";
  builtin?: boolean;        // 服务端读取 cases/builtin/ 时注入 true，读取 cases/custom/ 注入 false
  description: string;
  reviewHint: string;
  recommendedParams?: {
    temperature?: number;
    maxTokens?: number;
  };
  messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
  }>;
  tools?: ToolDefinition[];
  assertions: AssertionRule[];
}

// 3. 单模型单用例执行结果与测速指标
export interface ParsedToolCall {
  index: number;
  id?: string;
  name: string;
  rawArguments: string;
  parsedArguments?: Record<string, unknown>;
  parseError?: string;      // 若模型吐出的工具参数不是合法 JSON，记录报错详情
}

export interface SpeedMetrics {
  ttftMs: number | null;           // 首字延迟（请求发出 -> 收到第1个非空内容/思考/工具增量）
  thinkingMs: number | null;       // 思考阶段耗时（若有思考输出）
  decodeMs: number;                // 纯生成阶段耗时（首字到达 -> 流结束）
  totalMs: number;                 // 端到端总耗时（请求发出 -> 流结束）
  promptTokens: number | null;
  thinkingTokens: number;          // 思考部分 Token 数（估算或接口返回）
  answerTokens: number;            // 正文+工具调用部分 Token 数
  completionTokens: number;        // 总输出 Token 数
  tokenCountSource: "usage" | "estimated"; // 区分来自接口 usage 精确值还是本地分词估算值
  decodeTokensPerSec: number;      // 【核心指标】纯生成吐字速度
  e2eTokensPerSec: number;         // 含首字等待的端到端综合速度
}

export interface AssertionResult {
  rule: AssertionRule;
  passed: boolean;
  actualSummary?: string;          // 帮助用户一眼看懂失败原因，如 "实际字数 214 字，超出上限 190" 或 "实际值: \"PO-2026...\" !== null"
}

export interface CaseModelRunResult {
  caseId: string;
  modelId: string;
  modelName: string;
  status: "pending" | "warming_up" | "running" | "completed" | "error" | "aborted";
  errorMessage?: string;
  thinkingText: string;            // 剥离出的推理思考内容
  answerText: string;              // 剥离 <think> 后的干净正文内容
  rawContent: string;              // 原始完整拼接内容（供排查）
  toolCalls: ParsedToolCall[];
  metrics?: SpeedMetrics;
  assertionResults: AssertionResult[];
  passedCount: number;
  totalAssertions: number;
  repeatRuns?: SpeedMetrics[];     // 若开启连跑 3 次取均值，保留每次明细，metrics 存均值
}
```

---

## 四、 后端核心实现细节（防坑重中之重）

Grok 在编写 `server/` 时，必须严格处理以下 5 个真实工程细节，否则测本地模型会出现严重偏差或报错：

### 4.1 高精度测速公式（严禁把 Prefill 时间混入 Decode 吐字速度！）
1. 在 `fetch(`${baseUrl}/chat/completions`)` 发出前一刻记录 `tStart = performance.now()`。
2. 收到 SSE 流中**第一个非空有效增量**（无论是 `delta.reasoning_content`、`delta.reasoning`、`delta.content` 非空字符，还是首个 `delta.tool_calls`）时，记录 `tFirstToken = performance.now()`，计算 `ttftMs = Math.round(tFirstToken - tStart)`。
3. 流正常结束时记录 `tEnd = performance.now()`：
   - `totalMs = Math.round(tEnd - tStart)`
   - `decodeMs = tFirstToken ? Math.max(Math.round(tEnd - tFirstToken), 1) : totalMs`
   - **纯生成吐字速度 (`decodeTokensPerSec`)**：
     - 当 `completionTokens > 1 && tFirstToken` 时：`Number(((completionTokens - 1) / (decodeMs / 1000)).toFixed(1))`
     - 当只有 1 个 Token 时：`Number((1 / (totalMs / 1000)).toFixed(1))`
   - **综合吞吐速度 (`e2eTokensPerSec`)**：`Number((completionTokens / Math.max(totalMs / 1000, 0.001)).toFixed(1))`
4. **Token 统计双保险**：
   - 请求体默认附带 `stream: true` 和 `stream_options: { include_usage: true }`。
   - **兼容性自动降级**：部分本地旧版推理服务遇到不认识的 `stream_options` 会返回 HTTP `400`。若首次请求立即返回 `400`，自动移除 `stream_options` 透明重试一次！
   - **估算兜底**：若流结束仍未拿到 `usage.completion_tokens`，使用轻量中英文混合估算函数（例如：每个中文字符计 `0.65~1` token 或按 CJK 字符 `1` token + 英文单词/标点分段统计，保持统一标尺即可），并将 `tokenCountSource` 设为 `"estimated"`（前端展示时加 `~` 号提示，绝不允许出现 `0 tok/s` 或 `NaN`）。

### 4.2 思考过程（Thinking / Reasoning）双格式实时状态机
不同厂商与本地引擎输出思考过程有两种主流格式，解析器必须**同时支持**：
1. **独立字段格式**（DeepSeek API / 硅基流动 / OpenRouter 等）：流式增量位于 `delta.reasoning_content` 或 `delta.reasoning`。
2. **正文内嵌标签格式**（Ollama / llama.cpp / LM Studio 跑 Qwen3、DeepSeek-R1-Distill 等）：思考内容包裹在 `delta.content` 开头的 `<think>...</think>` 中，且 `<think>` 或 `</think>` 标签**极可能被跨两个 SSE chunk 切碎**（例如前一个 chunk 结尾是 `"</thi"`，后一个 chunk 开头是 `"nk>\n{"`）。
   - 解析器需维护流式缓冲区状态，准确把 `<think>` 与 `</think>` 之间的文本归入 `thinkingText` 并统计 `thinkingMs`（从首个思考字符到 `</think>` 闭合或首个正文字符出现的时间），把 `</think>` 之后的文本归入 `answerText`。
   - **关键点**：所有自动断言规则（`json_valid`、`length_between`、`regex_match` 等）**一律只针对剥离 `<think>...</think>` 后的 `answerText` 执行**，防止模型因为带了思考过程而被误判为 JSON 格式错误或字数超标！

### 4.3 流式 `tool_calls` 分片安全拼接器
OpenAI 流式协议中，`delta.tool_calls` 是一个数组，每个元素带有 `index`：
- 首个分片包含 `id` 和 `function.name`，后续多个分片逐步拼接 `function.arguments` 字符串碎片。
- 后端必须按 `index` 建立 Map 累加 `rawArguments`；流结束后对每个工具的 `rawArguments` 执行 `try { JSON.parse(...) } catch (err)`，成功则填入 `parsedArguments`，失败则记录 `parseError`（这恰恰能抓出低量化本地模型把 JSON 参数写坏的现场！）。
- 注意：当某个 Case 没有配置 `tools`（或 `tools` 为空数组）时，请求体中**不要发送 `tools` 字段**，以免不支持 Function Calling 的纯文本本地模型报错。

### 4.4 本地模型专属保护：「串行测速模式」与「显存预热（Warmup）」
这是本工具区别于外行玩具的核心设计，前端发起 `POST /api/runs/stream` 时支持传入：
```ts
export interface StartRunRequest {
  caseIds: string[];
  modelIds: string[];
  executionMode: "parallel" | "sequential"; // 并发赛跑 vs 串行独立测速
  warmup: boolean;                          // 是否在测每个模型前先发极短请求热加载进显存
  repeatCount: 1 | 3;                       // 单次跑还是连跑 3 次取速度均值（回答内容取最后一次）
  overrideParams?: {
    temperature?: number;
    maxTokens?: number;
  };
}
```
- **为什么必须有 `sequential`（串行模式）**：如果用户在一台 16G/24G 电脑上用 Ollama 同时选了 `Qwen-14B-Q4` 和 `Qwen-14B-Q8` 点“并发运行”，Ollama 会发生显存排队换入换出或双模型抢占带宽，导致测出来的 `TTFT` 暴涨十几秒、`Tokens/s` 腰斩，数据完全失真！
  - 前端交互要求：当检测到用户勾选的模型中有 `>= 2` 个 `isLocal === true` 的模型时，**自动默认选中「串行独立测速（防抢显存）」**（用户仍可手动切回并发模式）。
- **预热开关（`warmup: true`）**：对每个被测模型，在跑正式 Case 之前，先发送一条 `{ messages: [{ role: "user", content: "hi" }], max_tokens: 1, stream: false }` 请求（前端状态显示 `🔥 显存预热中...`），待返回后再开始正式 Case 的高精度计时，彻底剔除 Ollama 冷启动读盘加载模型的数秒延迟！

### 4.5 确定性断言引擎规则明细（`server/src/services/assertions.ts`）
对剥离思考后的 `cleanAnswer = answerText.trim()` 执行校验：
1. `json_valid`：若 `allowCodeFence` 为 `true` 可先剥离首尾 ```` ```json ... ``` ````，默认 `false` 直接 `JSON.parse(cleanAnswer)`，不抛异常且结果非空即通过。
2. `json_path_equals`：先按规则 1 解析出 JSON 对象，再按 `rule.path` 点号路径（如 `"invoice_code"`、`"summary.count"`）取值，与 `rule.expected` 做深度相等比较（注意 `null === null`、`false === false`、`8640 === 8640` 严格区分类型）。
3. `length_between`：计算 `[...cleanAnswer].length`（按 Unicode 码点字符数统计中文更准确），判断是否满足 `min <= len && len <= max`，并在 `actualSummary` 中返回 `"实际长度: X 字符"`。
4. `contains_all`：`rule.values` 中所有子串均出现在 `cleanAnswer` 中；若失败，列出缺失了哪几个词。
5. `contains_any`：`rule.values` 中至少有 1 个子串出现在 `cleanAnswer` 中。
6. `not_contains`：`rule.values` 中没有任何一个子串出现在 `cleanAnswer` 中；若失败，明确指出误触了哪个违禁词（如 `"误触禁用词: 算力"`）。
7. `regex_match`：`new RegExp(rule.pattern, rule.flags || "").test(cleanAnswer)`。
8. `tool_called`：`toolCalls` 中存在 `name === rule.toolName` 且 `!parseError` 的合法工具调用。
9. `tool_args_match`：找到 `name === rule.toolName` 的 `parsedArguments`，检查 `rule.expectedArgs` 中的每个字段是否匹配（若期望值是基础类型数组如 `["dau", "retention_d1"]`，比较时忽略数组元素先后顺序，只要元素集合与长度完全一致即算通过）。
10. `no_tool_called`：`toolCalls.length === 0` 即通过；若 `toolCalls.length > 0`，判定失败并在 `actualSummary` 中提示违规调用了哪个工具及编造的参数。

### 4.6 后端 REST / SSE 接口汇总
| 方法与路径 | 功能说明 |
| :--- | :--- |
| `GET /api/models` | 获取已保存的模型列表（`apiKey` 脱敏返回） |
| `POST /api/models` | 新增模型配置并持久化至 `data/models.local.json` |
| `PUT /api/models/:id` | 更新模型配置（若前端未修改脱敏占位符，保留原真实 `apiKey`） |
| `DELETE /api/models/:id` | 删除指定模型配置 |
| `POST /api/models/discover` | 传入 `{ baseUrl, apiKey, modelId? }`，请求上游 `GET {baseUrl}/models`（针对 Ollama 同时兼容 `/api/tags` 或 `/v1/models`），返回可用模型 ID 列表供前端勾选 |
| `POST /api/models/:id/ping` | 发送极简请求验证连通性，返回 `{ ok, latencyMs, error? }` |
| `GET /api/cases` | 扫描合并 `cases/builtin/*.json`（`builtin: true`）与 `cases/custom/*.json`（`builtin: false`） |
| `POST /api/cases` | 新建自定义 Case 写入 `cases/custom/{id}.json`（校验 ID 安全文件名） |
| `PUT /api/cases/:id` | 修改自定义 Case（若目标为 `builtin` 则拒绝并返回 403，提示先克隆） |
| `DELETE /api/cases/:id` | 删除自定义 Case（`builtin` 禁止删除） |
| `POST /api/runs/stream` | 启动评测，响应头 `Content-Type: text/event-stream; charset=utf-8`、`Cache-Control: no-cache`、`X-Accel-Buffering: no`，实时推送状态变更、思考增量、正文增量、工具调用与最终指标断言，并在跑完后落盘保存至 `data/runs/{runId}.json`；监听客户端断开连接自动 `abort()` 上游请求 |
| `GET /api/runs` | 获取历史评测记录摘要列表（按时间倒序，最多返回最近 50 条） |
| `GET /api/runs/:id` | 获取某次历史评测的完整详情快照（含完整回答与对比数据） |
| `DELETE /api/runs/:id` | 删除某条历史评测快照 |

> **Vite 开发代理特别提醒**：在 `client/vite.config.ts` 配置 `/api` 代理到 `http://127.0.0.1:3456` 时，确保不要缓冲 `text/event-stream` 响应，前端收到每个 SSE 事件能毫秒级实时流式渲染到界面上。

---

## 五、 前端界面与交互设计规范

整体视觉建议采用**高信息密度、深色极客实验室风格（或支持深浅切换，默认深色石板灰 `#0B0F17` 搭配青蓝/翠绿状态高亮）**，排版克制利落，截图发公众号自带专业质感。

### 5.1 评测台页面（ArenaPage —— 默认主视图）
分为 **「单题同屏擂台」** 与 **「多题批量跑测」** 两种模式 Tab：

1. **顶部/左侧控制台**：
   - **选择 Case**：下拉或弹窗搜索选择 Case（展示分类徽章、难度、简述；点击可展开预览完整 Prompt 和挂载的 Tools）。
   - **选择参测模型（多选）**：以胶囊标签展示已配置的模型，点击勾选 1~4 个模型参与同台测试（若尚未配置模型，醒目引导一键添加 Ollama 或 API）。
   - **运行策略栏**：
     - 模式切换：`⚡ 同屏并发赛跑` / `🛡️ 串行独立测速（防抢显存）`
     - 勾选项：`🔥 显存预热（剔除冷启动）`
     - 测速轮次：`1 次` / `连跑 3 次取均值`
     - 主操作按钮：`▶ 开始实测`（运行中变为红色的 `⏹ 停止运行`）。

2. **单题同屏擂台区（核心视觉区）**：
   - 根据选中模型数量自适应分栏网格（1栏 / 2栏并排 / 3栏并排 / 2×2 四宫格）。
   - **每张模型对比卡片（`ModelRunCard`）结构**：
     - **卡片头部**：模型名称 + 本地/云端徽章 + 运行状态指示灯 + 断言总览徽章（如绿底 `✅ 5/5 全通过` 或琥珀/红底 `⚠️ 3/5 通过`）。
     - **四格核心测速仪表条**（数字采用等宽字体 `font-mono` 对齐，全场最快项自动加闪电/高亮绿标）：
       - `首字 TTFT`（如 `340 ms`）
       - `吐字速度`（如 `52.4 tok/s`，若是估算值带浅色 `~` 标记）
       - `总耗时`（如 `6.8 s`）
       - `Token 消耗`（如 `正文 312 / 思考 480`）
     - **思考过程折叠面板**（仅当 `thinkingText` 非空时显示）：默认流式输出时微展开或可点击折叠，标明 `💭 思考耗时 3.2s · 480 tok`，与正文视觉明显区分。
     - **正文回答检视区**：右上角提供 **`[Markdown 预览 | Raw 原文]` 切换开关** 和 `复制回答` 按钮（测 `inst-02` 纯 CSV 或严格 JSON 时，切到 Raw 原文能直观检查首尾空白和反引号）。
     - **Agent 工具调用卡片区**（仅当存在 `toolCalls` 或该题挂载了 `tools` 时显示）：把模型发出的 `tool_calls` 渲染成结构化代码块卡片，清晰展示 `调用工具名`、`参数 JSON 格式化结果` 以及参数解析是否合法的绿色/红色标签。
     - **底部断言核验明细 & 人工看点栏**：展示每条 `AssertionRule` 的 `✅/❌` 状态及 `actualSummary` 详情；同时常驻一条柔和提示条显示该 Case 的 `💡 人工看点（reviewHint）`。

3. **多题批量跑测矩阵视图**：
   - 允许一次勾选多个 Case（例如一键全选「Agent 体检 3 题」或「全部 12 题」）× 多个模型。
   - 展示实时总进度条与一张 **「模型 × 用例」二维矩阵成绩单表格**：
     - 汇总顶栏显示每个模型的：**总断言通过率（%）**、**平均 Decode 速度（tok/s）**、**平均首字延迟（ms）**、**单轮总耗时**。
     - 点击矩阵任意单元格，可弹窗查看该模型在该题上的完整输出、思考过程与失分原因。

4. **博主专属导出工具栏（`ExportToolbar`）**：
   - **`📸 导出高清对比图 (PNG)`**：调用 `html-to-image` 将当前对比区域（自动附上题目标题、各模型核心测速指标与结果、底部干净的 `Tested with ModelProbe` 标识条，隐藏按钮等杂乱控件）导出下载为 2x 高分率 PNG 图片。
   - **`📋 复制 Markdown 测评报告`**：一键将当前对比结果格式化为工整的 Markdown 表格（含模型名、TTFT、吐字速度、总耗时、断言得分）复制到剪贴板，直接粘贴进公众号后台或 GitHub Issue。

### 5.2 用例库页面（CasesPage）
- 顶部分类过滤标签：`全部 (12+)`、`极限测速`、`指令遵循`、`中文去AI味`、`脏数据防幻觉`、`Agent工具调用`、`逻辑算账`、`代码实战` + 关键词搜索。
- 区分 `官方内置` 与 `我的自建` 徽章：
  - 内置 Case 可查看完整详情、点击 `⚡ 去评测台跑这题`、或点击 **`📄 克隆为自建用例`** 在此基础上修改。
  - 自建 Case 支持完整的可视化新建、编辑与删除：
    - 基础信息（标题、分类、难度、标签、描述、人工看点提示）；
    - 对话消息列表编辑器（支持增删 System / User 消息）；
    - 可选 `Tools (JSON Schema)` 编辑器（提供内置示例模板一键填入，保存时校验 JSON 语法）；
    - 可视化断言规则构建器（下拉选规则类型如“字数区间”“禁用词”“JSON路径等于”“必须调用工具”等，动态渲染对应参数输入框，零代码配置测试标准！）。

### 5.3 模型配置页面（ModelsPage）
- **快捷预设卡片栏**：点击 `Ollama 本地`、`LM Studio 本地`、`vLLM`、`DeepSeek`、`硅基流动`、`OpenRouter`、`阿里百炼`、`自定义接口` 自动填好默认 `Base URL` 与 `isLocal` 开关。
- **「🔍 拉取可用模型列表」按钮**：填好 `Base URL`（和可选 `API Key`）后点击，自动调用后端 `/api/models/discover`，弹出勾选框列出本机 Ollama 已下载的所有模型或云端模型列表，**支持一次勾选多个模型批量导入**（免去手动敲 `qwen2.5:14b-instruct-q4_K_M` 拼错字母的痛苦！）。
- 每张已添加的模型卡片支持 `📡 测连通性`、`编辑`、`删除`。

---

## 六、 已预置的 12 个内置本地模型测试集一览

项目 `cases/builtin/` 目录下已经预置了 12 个精心打磨的 JSON 用例文件，**实现代码时请直接读取加载，严禁删除或简化替换**：

| 用例 ID | 分类 | 标题 | 核心检测目标（针对本地部署痛点） |
| :--- | :--- | :--- | :--- |
| `speed-01-decode-steady` | `speed` | 【极限吐字测速】通俗类比讲透 KV Cache | 短输入长输出，纯净测量显卡显存带宽稳态 `Decode Tokens/s` |
| `speed-02-long-prefill-ttft` | `speed` | 【长文预填充测速】2300字上线评审口水话纪要 | 压测本地长文本 `TTFT` 首字延迟，同时测中途推翻旧方案的抗干扰提取 |
| `inst-01-five-constraints` | `instruction` | 【量化照妖镜·五重紧箍咒】字数+禁词+必含词+纯文本+问号收尾 | Q4/IQ3 量化智商损耗最敏感探针，5 项代码硬约束零误差判分 |
| `inst-02-pure-csv-no-chatter` | `instruction` | 【零废话管线测试】杂乱文本直出纯 CSV | 测能否忍住不加“好的”和 ```` ``` ```` 代码块，直接嵌入自动化脚本 |
| `zh-01-de-ai-rewrite` | `chinese` | 【去 AI 味改写】大厂黑话+翻译腔周报转人话 | 检验中文母语语感与洗稿去黑话能力，同时锁死 4 个核心数字不漏 |
| `zh-02-subtext-comprehension` | `chinese` | 【中式潜台词】听懂甲方与领导群聊委婉拒绝 | 检验海外模型与小模型最弱的中式职场弦外之音理解 |
| `extract-01-ocr-anti-hallucination` | `extraction` | 【脏文本提取+防幻觉埋坑】OCR 报销单与口头改价 | 原文故意不提发票代码，看模型老实填 `null` 还是凭空瞎编单号 |
| `agent-01-tool-selection` | `agent` | 【Agent 单步调工具】四选一近似工具与枚举/数组传参 | 检验 Function Calling 工具辨析与复杂 JSON Schema 参数准确性 |
| `agent-02-missing-param-restraint` | `agent` | 【Agent 防瞎编克制力】高危工具缺失必填参数停手测试 | 抓出看到工具就瞎编金额与审批单号硬调的危险小模型 |
| `agent-03-parallel-tool-calls` | `agent` | 【Agent 并行调度】单轮同时触发 3 个独立工具调用 | 检验模型及 Ollama/vLLM 流式多工具并行返回与拼接兼容性 |
| `logic-01-gpu-billing-trap` | `logic` | 【反背题算账】算力首单半价+共享云盘+满减连环坑 | 100% 原创多步算账陷阱，对比开启/关闭思考模式的推理准确率与耗时 |
| `code-01-async-concurrency-fix` | `coding` | 【本地编程搭子测试】修复 `forEach(async)` 并手写原生并发池 | 检验能否胜任离线本地编程助手及无第三方库约束下的代码质量 |

---

## 七、 最终验收标准清单（Acceptance Checklist）

开发完成后，将严格按以下 8 条标准逐项运行验收：

- [ ] **1. 工程与启动验收**：根目录下执行 `npm install` 无报错；`npm run build` 前后端 TypeScript 编译零错误；`npm run dev` 一条命令同时拉起前后端服务，浏览器访问前端页面正常渲染无控制台报错；生产模式 `npm start` 单端口可正常访问页面与接口。
- [ ] **2. 安全与 Git 隔离验收**：`.gitignore` 已正确排除 `node_modules`、`dist`、`data/models.local.json`、`data/runs/`、`.env`；`GET /api/models` 返回的 `apiKey` 已脱敏，但后端发起实际模型请求时能正确读取真实 Key，且编辑模型名称不重填 Key 时不会把掩码字符串覆盖存盘。
- [ ] **3. 内置与自定义用例管理验收**：`GET /api/cases` 完整加载 `cases/builtin/` 下全部 **12 个**预置用例且字段无丢失；内置用例受只读保护但支持一键克隆为自定义用例；新建、编辑、删除自定义用例（含 Tools 与可视化断言规则）正常落盘至 `cases/custom/`。
- [ ] **4. 模型发现与连通性验收**：模型页点击预设（如 Ollama）自动填好默认地址；`/api/models/discover` 能正常拉取模型列表（优雅处理连接失败错误提示而非崩溃）；连通性 Ping 测试正常返回延迟。
- [ ] **5. 流式测速、思考剥离与工具拼接验收**：
  - SSE 实时流式推送丝滑无整包卡顿；
  - `ttftMs`、`decodeTokensPerSec`、`totalMs` 计算准确，当上游不返回 `usage` 或不支持 `stream_options` 时能自动降级估算，绝不出现 `NaN` / `Infinity`；
  - 同时兼容 `delta.reasoning_content` 与跨分片 `<think>...</think>` 标签剥离，且自动断言只校验剥离思考后的正文；
  - 流式 `tool_calls` 分片能按 `index` 完整拼接并渲染出工具调用卡片。
- [ ] **6. 本地串行模式与预热（Warmup）验收**：`executionMode: "sequential"` 确实严格按模型顺序串行请求而非并发齐发；开启 `warmup: true` 时确实先完成预热请求再开始正式计时；前端停止按钮能立即中断后端正在进行的流式请求。
- [ ] **7. 10 类断言规则准确性验收**：针对合法/非法 JSON、点号路径全等（含 `null` 和 `false`）、字数区间、必含/任含/禁含词、正则、工具命中/参数集合忽略顺序匹配/禁调工具，判分结果与 `actualSummary` 提示完全准确。
- [ ] **8. 批量矩阵、历史快照与导出功能验收**：多题批量模式汇总表计算准确；跑完自动保存历史记录且可随时在历史抽屉回放；「复制 Markdown 报告」与「导出高清 PNG 对比图」功能实测可用。
