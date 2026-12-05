import assert from "node:assert/strict";
import test from "node:test";
import { applyRunEvent, type RunCellView } from "../../../shared/runEvents";
import type { VisualGenerationStage } from "../../../shared/types";

test("stage events preserve earlier artifacts, stream the current stage, and survive history serialization", () => {
  const initial: RunCellView = {
    caseId: "visual", modelId: "a", modelName: "a", status: "running",
    thinkingText: "", answerText: "", rawContent: "",
  };
  const previous: VisualGenerationStage = {
    title: "基础", task: "构建基础", kind: "generation", status: "completed",
    thinkingText: "done", answerText: "<html></html>", code: "<html></html>",
  };
  const current: VisualGenerationStage = {
    title: "细节", task: "添加细节", kind: "generation", status: "running",
    thinkingText: "", answerText: "",
  };
  let cells = applyRunEvent([initial, { ...initial, modelId: "b" }], {
    type: "stages", caseId: "visual", modelId: "a", activeStage: 1, stages: [previous, current],
  });
  cells = applyRunEvent(cells, { type: "delta", caseId: "visual", modelId: "a", channel: "thinking", text: "thinking" });
  cells = applyRunEvent(cells, { type: "delta", caseId: "visual", modelId: "a", channel: "answer", text: "partial" });
  assert.equal(cells[0].thinkingText, "thinking");
  assert.equal(cells[0].stages![1].thinkingText, "thinking");
  assert.equal(cells[0].stages![1].answerText, "partial");
  assert.equal(cells[0].stages![0].code, "<html></html>");
  assert.equal(cells[1].stages, undefined);
  assert.equal(previous.thinkingText, "done");
  assert.equal(current.answerText, "");

  const result: RunCellView = { ...cells[0], status: "error", errorMessage: "阶段失败" };
  cells = applyRunEvent(cells, { type: "result", result });
  const restored = JSON.parse(JSON.stringify(cells)) as RunCellView[];
  assert.equal(restored[0].stages![0].code, "<html></html>");
  assert.equal(restored[0].stages![1].thinkingText, "thinking");
  cells = applyRunEvent(restored, { type: "clear", caseId: "visual", modelId: "a" });
  assert.equal(cells[0].stages, undefined);
  assert.equal(cells[0].activeStage, undefined);
  assert.equal(cells[0].answerText, "");
});

test("metrics events update live metrics and active stage metrics, then clear on result or reset", () => {
  const initial: RunCellView = {
    caseId: "speed", contextLength: 2048, modelId: "a", modelName: "a", status: "running",
    thinkingText: "", answerText: "", rawContent: "",
  };
  const liveSnapshot = {
    ttftMs: 420, thinkingMs: 300, decodeMs: 600, totalMs: 1020,
    promptTokens: 2048, thinkingTokens: 15, answerTokens: 25, completionTokens: 40,
    tokenCountSource: "estimated" as const, prefillTokensPerSec: 4876.2, decodeTokensPerSec: 65,
    e2eTokensPerSec: 39.2, processMemoryMb: 1200, processMemoryDeltaMb: 32,
  };
  let cells = applyRunEvent([initial], {
    type: "metrics", caseId: "speed", contextLength: 2048, modelId: "a", metrics: liveSnapshot,
  });
  assert.deepEqual(cells[0].liveMetrics, liveSnapshot);
  assert.equal(cells[0].liveTtftMs, 420);
  assert.equal(cells[0].metrics, undefined);

  const finalMetrics = { ...liveSnapshot, totalMs: 1250, tokenCountSource: "usage" as const };
  cells = applyRunEvent(cells, {
    type: "result", result: { ...initial, status: "completed", metrics: finalMetrics },
  });
  assert.equal(cells[0].liveMetrics, undefined);
  assert.equal(cells[0].liveTtftMs, null);
  assert.deepEqual(cells[0].metrics, finalMetrics);

  // Stage-level live metrics update the active stage without mutating earlier stages.
  const staged: RunCellView = {
    caseId: "visual", modelId: "a", modelName: "a", status: "running",
    thinkingText: "", answerText: "", rawContent: "", activeStage: 1,
    stages: [
      { title: "规划", task: "规划", kind: "planning", status: "completed", thinkingText: "", answerText: "", metrics: finalMetrics },
      { title: "阶段 1", task: "基础", kind: "generation", status: "running", thinkingText: "", answerText: "" },
    ],
  };
  const stageLive = { ...liveSnapshot, totalMs: 500 };
  const combinedLive = { ...liveSnapshot, totalMs: 1750 };
  const updatedStaged = applyRunEvent([staged], {
    type: "metrics", caseId: "visual", modelId: "a", metrics: combinedLive, stageMetrics: stageLive,
  });
  assert.deepEqual(updatedStaged[0].liveMetrics, combinedLive);
  assert.deepEqual(updatedStaged[0].stages![1].metrics, stageLive);
  assert.deepEqual(updatedStaged[0].stages![0].metrics, finalMetrics);

  const errored = applyRunEvent(updatedStaged, {
    type: "status", caseId: "visual", modelId: "a", modelName: "a", status: "error", errorMessage: "失败",
  });
  assert.equal(errored[0].liveMetrics, undefined);
});
