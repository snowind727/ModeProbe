import type { RunRecord, RunSummary } from "../../../shared/types";

export function summarizeRun(run: RunRecord): RunSummary {
  return {
    id: run.id,
    createdAt: run.createdAt,
    status: run.status,
    executionMode: run.request.executionMode,
    warmup: run.request.warmup,
    repeatCount: run.request.repeatCount,
    caseTitles: run.cases.map((item) => item.title),
    modelNames: run.models.map((item) => item.name),
    cases: run.cases.map(({ id, title, kind, renderMode, autoSplit, contextLengths, contextWindow, maxTokens, attachmentNames }) => ({
      id, title, kind, renderMode, autoSplit, contextLengths, contextWindow, maxTokens, attachmentNames,
    })),
    models: run.models.map(({ id, name, isLocal, engine }) => ({ id, name, isLocal, engine })),
    results: run.results.map((result) => {
      const stages = result.stages?.filter((stage) => stage.kind === "generation") ?? [];
      return {
        caseId: result.caseId,
        contextLength: result.contextLength,
        modelId: result.modelId,
        modelName: result.modelName,
        status: result.status,
        errorMessage: result.errorMessage,
        metrics: result.metrics,
        hasAnswer: !!result.answerText?.trim(),
        stageCount: stages.length,
        completedStageCount: stages.filter((stage) => stage.status === "completed").length,
      };
    }),
  };
}
