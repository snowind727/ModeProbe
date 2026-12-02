// 前后端共享数据契约：聚焦「上下文测速」与「直观画面对比」。

export type ProviderPreset = "omlx" | "strata" | "custom";

export type ApiProtocol = "openai-completions" | "openai-responses" | "anthropic-messages" | "gemini";

export type InferenceEngine = "llama.cpp" | "mlx" | "strata" | "splash";

export interface ReasoningLevel {
  level: string;
  apiValue: string;
}

export interface DiscoveredModel {
  id: string;
  name: string;
  engine?: InferenceEngine;
  contextWindow?: number;
  maxTokens?: number;
  input?: Array<"text" | "image">;
  reasoningEnabled?: boolean;
  reasoningEfforts?: ReasoningLevel[];
}

export interface ModelConfig {
  id: string;
  name: string;
  preset: ProviderPreset;
  isLocal: boolean;
  baseUrl: string;
  protocol?: ApiProtocol;
  apiKey?: string;
  modelId?: string;
  tags?: string[];
  defaultParams?: {
    temperature?: number;
    maxTokens?: number;
    timeoutSec?: number;
  };
  models?: DiscoveredModel[];
  createdAt: string;
}

/** 返回给前端的模型配置：apiKey 已脱敏。 */
export interface ModelConfigView extends ModelConfig {
  hasApiKey: boolean;
}

export type CaseKind = "context-speed" | "visual" | "text";

export type VisualRenderMode = "svg" | "html" | "3d";

export interface TestCase {
  id: string;
  title: string;
  kind: CaseKind;
  builtin?: boolean;
  /** 是否在评测台隐藏（默认 false，即上架）。 */
  hidden?: boolean;
  description: string;
  /** 仅 visual 用例使用：决定卡片直出渲染器。 */
  renderMode?: VisualRenderMode;
  /** 仅 context-speed 用例使用：默认上下文档位（token 数）。 */
  contextLengths?: number[];
  /** 用例级最大输出 token 上限（视觉类用例通常需要 4096~8192）。 */
  maxTokens?: number;
  /** 提示词消息。context-speed 用例中可使用 {{CONTEXT}} 占位符插入动态上下文。 */
  messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
  }>;
}

export interface SpeedMetrics {
  ttftMs: number | null;
  thinkingMs: number | null;
  decodeMs: number;
  totalMs: number;
  promptTokens: number | null;
  thinkingTokens: number;
  answerTokens: number;
  completionTokens: number;
  tokenCountSource: "usage" | "estimated";
  prefillTokensPerSec: number | null;
  decodeTokensPerSec: number;
  e2eTokensPerSec: number;
  /** 本地推理引擎进程树峰值物理内存（MB），云端模型为 null。 */
  processMemoryMb: number | null;
  /** 请求期间进程内存峰值减去请求前基线（MB）；开启预热时基线已包含模型加载。 */
  processMemoryDeltaMb: number | null;
  /** 与峰值采用相同口径的请求前基线（MB），旧记录可能缺失。 */
  processMemoryBaselineMb?: number | null;
  /** macOS 字节级物理占用，或不支持时的 RSS；旧记录可能缺失。 */
  processMemorySource?: "footprint" | "rss";
}

export interface CaseModelRunResult {
  caseId: string;
  /** 仅 context-speed 有效，标记当前单元格对应的上下文档位（token 数）。 */
  contextLength?: number;
  modelId: string;
  modelName: string;
  status: "pending" | "warming_up" | "running" | "completed" | "error" | "aborted";
  errorMessage?: string;
  thinkingText: string;
  answerText: string;
  rawContent: string;
  metrics?: SpeedMetrics;
  repeatRuns?: SpeedMetrics[];
}

export interface RunTarget {
  providerId: string;
  modelId: string;
  reasoningEffort?: string;
  label?: string;
}

export interface RunAttachment {
  name: string;
  mimeType: string;
  size: number;
  /** 纯 Base64 内容（不含 data:...;base64, 前缀），直接发给模型不做文字提取。 */
  base64: string;
}

export interface StartRunRequest {
  caseIds: string[];
  modelIds?: string[];
  targets?: RunTarget[];
  /** 可选覆盖 context-speed 用例的测试档位（token 数列表）。 */
  contextLengths?: number[];
  /** 可选上传文档，直接透传给模型，不提取文字。 */
  attachments?: RunAttachment[];
  executionMode: "parallel" | "sequential" | "manual";
  warmup: boolean;
  repeatCount: 1 | 3;
  overrideParams?: {
    temperature?: number;
    maxTokens?: number;
  };
}

export interface RunCaseMeta {
  id: string;
  title: string;
  kind: CaseKind;
  renderMode?: VisualRenderMode;
  contextLengths?: number[];
  attachmentNames?: string[];
}

export interface RunModelMeta {
  id: string;
  name: string;
  isLocal: boolean;
  engine?: InferenceEngine;
}

export interface RunRecord {
  id: string;
  createdAt: string;
  status: "completed" | "aborted" | "error";
  request: StartRunRequest;
  cases: RunCaseMeta[];
  models: RunModelMeta[];
  results: CaseModelRunResult[];
}

export interface RunSummary {
  id: string;
  createdAt: string;
  status: RunRecord["status"];
  executionMode: StartRunRequest["executionMode"];
  warmup: boolean;
  repeatCount: 1 | 3;
  caseTitles: string[];
  modelNames: string[];
}

export type RunStreamEvent =
  | { type: "hello"; runId: string }
  | {
      type: "status";
      caseId: string;
      contextLength?: number;
      modelId: string;
      modelName: string;
      status: CaseModelRunResult["status"];
      errorMessage?: string;
      attempt?: number;
      repeatCount?: number;
    }
  | { type: "clear"; caseId: string; contextLength?: number; modelId: string }
  | {
      type: "delta";
      caseId: string;
      contextLength?: number;
      modelId: string;
      channel: "thinking" | "answer";
      text: string;
    }
  | {
      type: "ttft";
      caseId: string;
      contextLength?: number;
      modelId: string;
      ttftMs: number;
    }
  | { type: "result"; result: CaseModelRunResult }
  | { type: "done"; runId: string; status: RunRecord["status"] }
  | { type: "fatal"; message: string };
