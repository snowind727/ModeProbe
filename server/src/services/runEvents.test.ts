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
