import type { DiscoveredModel, TestCase } from "../../../shared/types";

/** 用例配置优先，其次模型配置；均未配置时保持未配置。测速不使用用例覆盖。 */
export function resolveCaseTokenLimits(
  testCase: Pick<TestCase, "kind" | "contextWindow" | "maxTokens">,
  model: Pick<DiscoveredModel, "contextWindow" | "maxTokens">,
): Pick<DiscoveredModel, "contextWindow" | "maxTokens"> {
  if (testCase.kind === "context-speed") return { maxTokens: model.maxTokens };
  return {
    contextWindow: testCase.contextWindow ?? model.contextWindow,
    maxTokens: testCase.maxTokens ?? model.maxTokens,
  };
}

/** 按文本估算检查上下文预算，不自动补充或改写输出上限。实际 token 数由模型服务校验。 */
export function resolveOutputBudget(input: {
  contextWindow?: number;
  maxTokens?: number;
  estimatedPromptTokens: number;
}): number | undefined {
  const { contextWindow, maxTokens, estimatedPromptTokens } = input;
  if (contextWindow == null) return maxTokens;
  if (!Number.isSafeInteger(contextWindow) || contextWindow <= 0) {
    throw new Error("上下文窗口必须是正整数");
  }
  const remaining = contextWindow - estimatedPromptTokens;
  if (remaining <= 0) {
    throw new Error(`输入文本估算为 ${estimatedPromptTokens} tokens，已达到上下文窗口 ${contextWindow}，请增加窗口或缩短提示词`);
  }
  if (maxTokens != null && maxTokens > remaining) {
    throw new Error(`输入文本估算 ${estimatedPromptTokens} tokens，加上输出上限 ${maxTokens} 超过上下文窗口 ${contextWindow}，请调整用例或模型配置`);
  }
  return maxTokens;
}
