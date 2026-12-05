import type { SpeedMetrics, TestCase, VisualGenerationStage, VisualRenderMode } from "../../../shared/types";
import { extractVisualCode } from "../../../shared/visualCode";
import { averageMetrics, isAbortError, runChat, type ChatRunOutput, type RunChatOptions } from "./llmRunner";

export interface VisualTask {
  title: string;
  task: string;
}

export function parseVisualPlan(answer: string): VisualTask[] {
  const fenced = answer.match(/```(?:json)?\s*\n([\s\S]*?)```/i)?.[1] ?? answer;
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  let value: unknown;
  try {
    value = JSON.parse(fenced.slice(start, end + 1));
  } catch {
    throw new Error("规划执行未返回有效的阶段计划，请重试或切换为一次执行");
  }
  const items = (value as { stages?: unknown } | null)?.stages;
  if (!Array.isArray(items) || items.length !== 3) {
    throw new Error("规划执行需要恰好 3 个生成阶段");
  }
  return items.map((item: unknown) => {
    const row = item as Partial<VisualTask> | null;
    if (typeof row?.title !== "string" || !row.title.trim() || row.title.length > 80
      || typeof row.task !== "string" || !row.task.trim() || row.task.length > 4000) {
      throw new Error("阶段计划缺少有效的标题或任务说明");
    }
    return { title: row.title.trim(), task: row.task.trim() };
  });
}

export function completeVisualCode(answer: string, mode: VisualRenderMode): string {
  const code = extractVisualCode(answer, mode);
  if (!code || (mode !== "svg" && (!/<html\b/i.test(code) || !/<body\b/i.test(code)
    || !/<\/body\s*>/i.test(code) || !/<\/html\s*>\s*$/i.test(code)
    || (code.match(/<script\b/gi)?.length ?? 0) !== (code.match(/<\/script\s*>/gi)?.length ?? 0)))) {
    throw new Error(`未返回完整的 ${mode === "svg" ? "SVG" : "HTML"}，可能只生成了思考或输出被截断；已停止后续阶段`);
  }
  return code;
}

/** 各请求累计，而不是把多个阶段当成重复测速求平均。 */
export function sumStageMetrics(list: SpeedMetrics[]): SpeedMetrics | undefined {
  if (!list.length) return undefined;
  const sum = (key: "totalMs" | "decodeMs" | "completionTokens" | "thinkingTokens" | "answerTokens") =>
    list.reduce((total, item) => total + item[key], 0);
  const nullableSum = (key: "thinkingMs" | "promptTokens" | "ttftMs") =>
    list.every((item) => item[key] == null) ? null : list.reduce((total, item) => total + (item[key] ?? 0), 0);
  const rate = (tokens: number, ms: number) => ms > 0 ? Math.round(tokens / ms * 10000) / 10 : 0;
  const memory = list.reduce((best, item) =>
    (item.processMemoryMb ?? -1) > (best.processMemoryMb ?? -1) ? item : best);
  const baseline = list[0].processMemoryBaselineMb;
  const memoryDelta = baseline != null && memory.processMemoryMb != null
    ? Math.max(0, Math.round((memory.processMemoryMb - baseline) * 10) / 10)
    : list.reduce<number | null>((peak, item) => item.processMemoryDeltaMb == null
      ? peak : Math.max(peak ?? 0, item.processMemoryDeltaMb), null);
  const completionTokens = sum("completionTokens");
  const totalMs = sum("totalMs");
  const decodeItems = list.filter((item) => item.ttftMs != null || item.completionTokens > 0);
  const decodeMs = decodeItems.reduce((total, item) => total + item.decodeMs, 0);
  const promptTokens = nullableSum("promptTokens");
  const prefillItems = list.filter((item) => item.ttftMs != null && item.ttftMs > 0 && item.promptTokens != null && item.promptTokens > 0);
  const prefillPromptTokens = prefillItems.reduce((total, item) => total + (item.promptTokens ?? 0), 0);
  const prefillTtftMs = prefillItems.reduce((total, item) => total + (item.ttftMs ?? 0), 0);
  return {
    ...memory,
    processMemoryBaselineMb: baseline ?? memory.processMemoryBaselineMb,
    processMemoryDeltaMb: memoryDelta,
    ttftMs: list[0].ttftMs,
    thinkingMs: nullableSum("thinkingMs"),
    decodeMs, totalMs, promptTokens, completionTokens,
    thinkingTokens: sum("thinkingTokens"), answerTokens: sum("answerTokens"),
    tokenCountSource: list.some((item) => item.tokenCountSource === "estimated") ? "estimated" : "usage",
    prefillTokensPerSec: prefillPromptTokens > 0 && prefillTtftMs > 0 ? rate(prefillPromptTokens, prefillTtftMs) : null,
    decodeTokensPerSec: rate(decodeItems.reduce((total, item) => total + Math.max(0, item.completionTokens - (item.ttftMs == null ? 0 : 1)), 0), decodeMs),
    e2eTokensPerSec: rate(completionTokens, totalMs),
  };
}

export async function runVisualGeneration(input: RunChatOptions & {
  mode: VisualRenderMode;
  onStages: (stages: VisualGenerationStage[], activeStage: number, metrics?: SpeedMetrics) => void;
  runner?: typeof runChat;
}): Promise<ChatRunOutput> {
  const { mode, onStages, runner = runChat, ...options } = input;
  const stages: VisualGenerationStage[] = [{
    title: "拆分任务", task: "根据原始提示词规划 3 个递进阶段", kind: "planning",
    status: "pending", thinkingText: "", answerText: "",
  }];
  let activeStage = 0;
  let lastOutput: ChatRunOutput | undefined;
  let lastCode: string | undefined;
  const metrics: SpeedMetrics[] = [];
  const publish = () => onStages(stages.map((stage) => ({ ...stage })), activeStage, sumStageMetrics(metrics));
  const checkAbort = () => {
    if (options.signal?.aborted) throw Object.assign(new Error("已停止"), { name: "AbortError" });
  };
  const execute = async (messages: TestCase["messages"]) => {
    checkAbort();
    const stage = stages[activeStage];
    stage.status = "running";
    publish();
    const output = await runner({
      ...options, messages,
      onFirstToken: activeStage === 0 ? options.onFirstToken : undefined,
      onDelta: (delta) => {
        stage.thinkingText += delta.thinking ?? "";
        stage.answerText += delta.answer ?? "";
        options.onDelta?.(delta);
      },
      onMetrics: (stageMetrics) => {
        stage.metrics = stageMetrics;
        const combined = sumStageMetrics([...metrics, stageMetrics]);
        if (combined) options.onMetrics?.(combined, stageMetrics);
      },
    });
    lastOutput = output;
    stage.thinkingText = output.thinkingText;
    stage.answerText = output.answerText;
    stage.metrics = output.metrics;
    metrics.push(output.metrics);
    if (output.aborted) throw Object.assign(new Error("已停止"), { name: "AbortError" });
    return output;
  };
  try {
    const format = mode === "svg" ? "完整 SVG" : "完整的单文件 HTML";
    const planning = await execute([...options.messages, { role: "user", content:
      `现在仅拆分上面的画面任务，不编写代码。输出恰好 3 个递进阶段的 JSON：{"stages":[{"title":"阶段标题","task":"本阶段的具体交付要求"}]}。`
      + `第 1 阶段只做最小可运行的结构、布局与基础交互；第 2 阶段增加主要内容和细节；第 3 阶段完善视觉、动态与剩余要求。`
      + `三个阶段合起来必须覆盖原始需求；每阶段都交付${format}。不要把所有细节放进第一阶段。每项 task 不超过 200 字，只返回 JSON。`,
    }]);
    const plan = parseVisualPlan(planning.answerText);
    stages[0].status = "completed";
    stages.push(...plan.map((task): VisualGenerationStage => ({
      ...task, kind: "generation", status: "pending", thinkingText: "", answerText: "",
    })));
    publish();
    for (let index = 0; index < plan.length; index += 1) {
      activeStage = index + 1;
      const output = await execute([...options.messages, { role: "user", content:
        `按以下计划逐步完成原始需求。本次只执行第 ${index + 1}/3 阶段。\n`
        + `完整计划：\n${plan.map((task, n) => `${n + 1}. ${task.title}：${task.task}`).join("\n")}\n\n`
        + `本阶段：${plan[index].title}\n${plan[index].task}\n\n`
        + (lastCode ? `上一阶段的完整代码如下，请在它的基础上增量完善并保留已有功能：\n<previous_artifact>\n${lastCode}\n</previous_artifact>\n\n` : "本阶段先建立最小可运行版本，不提前实现后续阶段的细节。\n")
        + `只返回本阶段可直接运行的${format}代码块，不返回差异补丁、片段或省略号。每阶段必须完整闭合标签、脚本并保留必要初始化。`
        + `保持原始需求的依赖约束和技术选择，沿用上一版的库版本及模块方式。聚焦本阶段，直接交付代码。`
        + (index === plan.length - 1 ? "这是最后阶段，必须覆盖原始需求的全部要求。" : ""),
      }]);
      lastCode = completeVisualCode(output.answerText, mode);
      stages[activeStage].code = lastCode;
      stages[activeStage].status = "completed";
      publish();
    }
    return { ...lastOutput!, metrics: sumStageMetrics(metrics)! };
  } catch (error) {
    const aborted = isAbortError(error) || !!options.signal?.aborted;
    const stage = stages[activeStage];
    stage.status = aborted ? "aborted" : "error";
    stage.errorMessage = error instanceof Error ? error.message : String(error);
    publish();
    if (aborted && options.returnPartialOnAbort) {
      return {
        thinkingText: stage.thinkingText,
        answerText: lastCode ?? "",
        rawContent: lastOutput?.rawContent ?? "",
        metrics: sumStageMetrics(metrics) ?? averageMetrics([]),
        aborted: true,
      };
    }
    throw error;
  }
}
