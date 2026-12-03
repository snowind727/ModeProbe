import assert from "node:assert/strict";
import test from "node:test";
import { filterHistory, type HistoryFilters } from "../../../shared/history";
import type { RunRecord, RunSummary } from "../../../shared/types";
import { averageMetrics } from "./llmRunner";
import { summarizeRun } from "./runSummary";

function historyFixture(id: string): RunRecord {
  return {
    id, createdAt: "2026-12-03T10:00:00.000Z", status: "completed",
    request: { caseIds: ["study"], executionMode: "sequential", warmup: true, repeatCount: 1 },
    cases: [{ id: "study", title: "深夜书房", kind: "visual", renderMode: "3d", autoSplit: true, maxTokens: 131072 }],
    models: [{ id: "model", name: "Qwen · xhigh", isLocal: true, engine: "splash" }],
    results: [{
      caseId: "study", modelId: "model", modelName: "Qwen · xhigh", status: "completed",
      thinkingText: "PRIVATE_THINKING", answerText: "PRIVATE_HTML", rawContent: "PRIVATE_RAW",
      metrics: { ...averageMetrics([]), totalMs: 1000, promptTokens: 200, answerTokens: 100, thinkingTokens: 300, completionTokens: 400 },
      stages: [
        { title: "规划", task: "规划", kind: "planning", status: "completed", thinkingText: "PRIVATE_PLAN", answerText: "PRIVATE_PLAN_JSON" },
        { title: "基础", task: "基础", kind: "generation", status: "completed", thinkingText: "PRIVATE_STAGE", answerText: "PRIVATE_STAGE", code: "PRIVATE_CODE" },
        { title: "细节", task: "细节", kind: "generation", status: "error", thinkingText: "PRIVATE_STAGE", answerText: "" },
      ],
    }],
  };
}

test("history summaries expose metrics and stage progress without large generated content", () => {
  const run = historyFixture("test");
  const summary = summarizeRun(run);
  assert.equal(summary.cases[0].autoSplit, true);
  assert.equal(summary.cases[0].maxTokens, 131072);
  assert.equal(summary.models[0].engine, "splash");
  assert.equal(summary.results[0].stageCount, 2);
  assert.equal(summary.results[0].completedStageCount, 1);
  assert.equal(summary.results[0].metrics?.completionTokens, 400);
  assert.equal(summary.results[0].hasAnswer, true);
  assert.doesNotMatch(JSON.stringify(summary), /PRIVATE_/);
  assert.ok(run.results[0].stages?.[1].code);
});

test("older runs without stage metadata retain their metrics and indicate missing answer text", () => {
  const run = historyFixture("legacy");
  delete run.cases[0].autoSplit;
  delete run.cases[0].maxTokens;
  delete run.results[0].stages;
  run.results[0].answerText = "";
  const summary = summarizeRun(run);
  assert.equal(summary.results[0].stageCount, 0);
  assert.equal(summary.results[0].completedStageCount, 0);
  assert.equal(summary.results[0].hasAnswer, false);
  assert.equal(summary.results[0].metrics?.totalMs, 1000);
});

test("history search combines case/model names, status, type and ordering without changing the source", () => {
  const recent = summarizeRun(historyFixture("recent"));
  const older: RunSummary = {
    ...summarizeRun(historyFixture("older")), createdAt: "2026-12-02T10:00:00.000Z", status: "error",
    caseTitles: ["上下文测速"], cases: [{ id: "speed", title: "上下文测速", kind: "context-speed" }],
    modelNames: ["Other model"],
  };
  const items = [older, recent];
  const base: HistoryFilters = { query: "", status: "all", kind: "all", order: "newest" };
  assert.deepEqual(filterHistory(items, base).map((item) => item.id), ["recent", "older"]);
  assert.equal(items[0].id, "older");
  assert.deepEqual(filterHistory(items, { ...base, query: " QWEN ", kind: "visual", status: "completed" }).map((item) => item.id), ["recent"]);
  assert.deepEqual(filterHistory(items, { ...base, query: "测速", kind: "context-speed", status: "error" }).map((item) => item.id), ["older"]);
  assert.deepEqual(filterHistory(items, { ...base, query: "recent", status: "error" }), []);
  assert.deepEqual(filterHistory(items, { ...base, order: "oldest" }).map((item) => item.id), ["older", "recent"]);
});
