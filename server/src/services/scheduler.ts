export interface PlanHooks {
  warmup: boolean;
  mode: "parallel" | "sequential";
  modelIds: string[];
  caseIds: string[];
  signal?: AbortSignal;
  onWarmup: (modelId: string) => Promise<void>;
  onCell: (modelId: string, caseId: string) => Promise<void>;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    const err = new Error("aborted");
    err.name = "AbortError";
    throw err;
  }
}

async function runModel(modelId: string, hooks: PlanHooks) {
  throwIfAborted(hooks.signal);
  if (hooks.warmup) await hooks.onWarmup(modelId);
  for (const caseId of hooks.caseIds) {
    throwIfAborted(hooks.signal);
    await hooks.onCell(modelId, caseId);
  }
}

/** sequential：模型之间严格排队。parallel：模型并发，同一模型内的题目仍按顺序跑。 */
export async function executePlan(hooks: PlanHooks): Promise<void> {
  if (hooks.mode === "sequential") {
    for (const modelId of hooks.modelIds) {
      await runModel(modelId, hooks);
    }
    return;
  }
  await Promise.all(hooks.modelIds.map((modelId) => runModel(modelId, hooks)));
}
