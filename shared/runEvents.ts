import type { CaseModelRunResult, RunStreamEvent } from "./types";

export type RunCellView = CaseModelRunResult & { attempt?: number; repeatCount?: number; liveTtftMs?: number | null };

function matchesCell(cell: RunCellView, caseId: string, modelId: string, contextLength?: number): boolean {
  return cell.caseId === caseId && cell.modelId === modelId && cell.contextLength === contextLength;
}

export function applyRunEvent(prev: RunCellView[], event: RunStreamEvent): RunCellView[] {
  if (event.type === "status") {
    return prev.map((cell) =>
      matchesCell(cell, event.caseId, event.modelId, event.contextLength)
        ? {
            ...cell,
            status: event.status,
            errorMessage: event.errorMessage,
            attempt: event.attempt,
            repeatCount: event.repeatCount,
            modelName: event.modelName || cell.modelName,
          }
        : cell,
    );
  }
  if (event.type === "clear") {
    return prev.map((cell) =>
      matchesCell(cell, event.caseId, event.modelId, event.contextLength)
        ? { ...cell, thinkingText: "", answerText: "", rawContent: "", liveTtftMs: null, stages: undefined, activeStage: undefined }
        : cell,
    );
  }
  if (event.type === "stages") {
    return prev.map((cell) => matchesCell(cell, event.caseId, event.modelId)
      ? {
          ...cell, stages: event.stages, activeStage: event.activeStage, metrics: event.metrics,
          thinkingText: event.stages[event.activeStage]?.thinkingText ?? "",
          answerText: event.stages[event.activeStage]?.answerText ?? "",
          liveTtftMs: null,
        }
      : cell);
  }
  if (event.type === "ttft") {
    return prev.map((cell) =>
      matchesCell(cell, event.caseId, event.modelId, event.contextLength)
        ? { ...cell, liveTtftMs: event.ttftMs }
        : cell,
    );
  }
  if (event.type === "delta") {
    return prev.map((cell) => {
      if (!matchesCell(cell, event.caseId, event.modelId, event.contextLength)) return cell;
      const field = event.channel === "thinking" ? "thinkingText" : "answerText";
      return {
        ...cell, [field]: cell[field] + event.text,
        stages: cell.stages?.map((stage, index) => index === cell.activeStage
          ? { ...stage, [field]: stage[field] + event.text } : stage),
      };
    });
  }
  if (event.type === "result") {
    return prev.map((cell) =>
      matchesCell(cell, event.result.caseId, event.result.modelId, event.result.contextLength)
        ? { ...cell, ...event.result }
        : cell,
    );
  }
  return prev;
}
