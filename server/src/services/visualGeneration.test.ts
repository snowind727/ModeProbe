import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";
import type { VisualGenerationStage } from "../../../shared/types";
import { averageMetrics, resolveStreamTokens, runChat, type ChatRunOutput, type RunChatOptions } from "./llmRunner";
import { completeVisualCode, parseVisualPlan, runVisualGeneration, sumStageMetrics } from "./visualGeneration";

const plan = JSON.stringify({ stages: [
  { title: "布局", task: "创建基础结构" },
  { title: "内容", task: "增加主要内容" },
  { title: "细节", task: "完成视觉和交互" },
] });
const html = (version: number) => `<!doctype html><html><head><title>v${version}</title></head><body><canvas id="v${version}"></canvas><script>void ${version};</script></body></html>`;
const options: RunChatOptions = {
  model: { id: "test", name: "test", preset: "custom", isLocal: false, baseUrl: "http://localhost", createdAt: "" },
  messages: [{ role: "user", content: "原始画面需求" }],
  reasoningEffort: "xhigh", maxTokens: 131072, returnPartialOnAbort: true,
};
function output(answerText: string, aborted = false): ChatRunOutput {
  return {
    answerText, thinkingText: "private reasoning", rawContent: answerText, aborted,
    metrics: {
      ...averageMetrics([]), ttftMs: 20, totalMs: 100, decodeMs: 80,
      thinkingMs: 30, completionTokens: 10, thinkingTokens: 2, answerTokens: 8,
      promptTokens: 5, tokenCountSource: "usage",
    },
  };
}

test("plans three stages and passes only the latest complete artifact with the original request", async () => {
  const requests: RunChatOptions[] = [];
  let stages: VisualGenerationStage[] = [];
  const result = await runVisualGeneration({
    ...options, mode: "3d",
    runner: async (input) => {
      requests.push(input);
      const answer = requests.length === 1 ? plan : html(requests.length - 1);
      input.onDelta?.({ thinking: "private reasoning" });
      input.onDelta?.({ answer });
      return output(answer);
    },
    onStages: (value) => { stages = value; },
  });
  assert.equal(requests.length, 4);
  for (const request of requests) {
    assert.equal(request.reasoningEffort, "xhigh");
    assert.equal(request.maxTokens, 131072);
    assert.deepEqual(request.messages[0], options.messages[0]);
    assert.ok(request.messages.every((message) => !message.content.includes("private reasoning")));
  }
  assert.ok(requests[2].messages.at(-1)!.content.includes(html(1)));
  assert.ok(requests[3].messages.at(-1)!.content.includes(html(2)));
  assert.ok(!requests[3].messages.at(-1)!.content.includes(html(1)));
  assert.equal(result.answerText, html(3));
  assert.equal(result.metrics.totalMs, 400);
  assert.equal(result.metrics.completionTokens, 40);
  assert.equal(result.metrics.thinkingTokens, 8);
  assert.deepEqual(stages.map((stage) => stage.status), ["completed", "completed", "completed", "completed"]);
  assert.deepEqual(stages.slice(1).map((stage) => stage.code), [html(1), html(2), html(3)]);
});

test("stops on incomplete code and preserves the preceding artifact and failed-stage reasoning", async () => {
  let count = 0;
  let stages: VisualGenerationStage[] = [];
  await assert.rejects(runVisualGeneration({
    ...options, mode: "html",
    runner: async () => output([plan, html(1), "<html><body><script>unfinished"][count++]),
    onStages: (value) => { stages = value; },
  }), /未返回完整/);
  assert.equal(count, 3);
  assert.equal(stages[1].code, html(1));
  assert.equal(stages[2].status, "error");
  assert.equal(stages[2].thinkingText, "private reasoning");
  assert.equal(stages[3].status, "pending");
});

test("stopping a stage preserves prior code and launches no further requests", async () => {
  let count = 0;
  let stages: VisualGenerationStage[] = [];
  const result = await runVisualGeneration({
    ...options, mode: "html",
    runner: async () => {
      count += 1;
      return output(count === 1 ? plan : count === 2 ? html(1) : "partial", count === 3);
    },
    onStages: (value) => { stages = value; },
  });
  assert.equal(result.aborted, true);
  assert.equal(result.answerText, html(1));
  assert.equal(stages[2].status, "aborted");
  assert.equal(count, 3);
});

test("malformed plans stop before generation and never become a successful result", async () => {
  let count = 0;
  let stages: VisualGenerationStage[] = [];
  await assert.rejects(runVisualGeneration({
    ...options, mode: "svg",
    runner: async () => { count += 1; return output("only reasoning, no JSON"); },
    onStages: (value) => { stages = value; },
  }), /有效的阶段计划/);
  assert.equal(count, 1);
  assert.equal(stages[0].status, "error");
});

test("accepts fenced plans and SVG, rejects truncated HTML and missing script endings", () => {
  assert.equal(parseVisualPlan(`\`\`\`json\n${plan}\n\`\`\``).length, 3);
  assert.equal(completeVisualCode('<svg xmlns="http://www.w3.org/2000/svg"></svg>', "svg"), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  assert.throws(() => completeVisualCode("```html\n<html><body><script>x\n```", "html"), /未返回完整/);
  assert.throws(() => completeVisualCode("<html><body><script>x</body></html>", "html"), /未返回完整/);
  assert.equal(sumStageMetrics([]), undefined);
});

test("stage metrics measure the chain's memory peak against its initial baseline", () => {
  const first = { ...output("").metrics, processMemoryMb: 120, processMemoryBaselineMb: 100, processMemoryDeltaMb: 20 };
  const next = { ...output("").metrics, processMemoryMb: 160, processMemoryBaselineMb: 120, processMemoryDeltaMb: 40 };
  const total = sumStageMetrics([first, next]);
  assert.equal(total?.processMemoryMb, 160);
  assert.equal(total?.processMemoryBaselineMb, 100);
  assert.equal(total?.processMemoryDeltaMb, 60);
});

test("the full pipeline uses four streamed API calls with unchanged reasoning and output settings", async (t) => {
  const requests: Array<{ max_tokens?: number; reasoning_effort?: string; messages: RunChatOptions["messages"] }> = [];
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    requests.push(JSON.parse(raw));
    const answer = requests.length === 1 ? plan : html(requests.length - 1);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end([
      { choices: [{ delta: { reasoning_content: "thinking" } }] },
      { choices: [{ delta: { content: answer } }] },
      { choices: [], usage: { prompt_tokens: 10, completion_tokens: 20 } },
    ].map((value) => `data: ${JSON.stringify(value)}\n\n`).join("") + "data: [DONE]\n\n");
  }).listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((err) => err ? reject(err) : resolve());
    server.closeAllConnections();
  }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  let stages: VisualGenerationStage[] = [];
  const result = await runVisualGeneration({
    ...options, mode: "3d",
    model: { ...options.model, baseUrl: `http://127.0.0.1:${address.port}/v1`, modelId: "test" },
    onStages: (value) => { stages = value; },
  });
  assert.equal(requests.length, 4);
  assert.ok(requests.every((request) => request.max_tokens === 131072 && request.reasoning_effort === "xhigh"));
  assert.ok(requests[2].messages.at(-1)!.content.includes(html(1)));
  assert.equal(result.answerText, html(3));
  assert.equal(result.metrics.completionTokens, 80);
  assert.equal(stages[3].code, html(3));
});

test("live metrics accumulate across stages without corrupting rates during next-stage prefill", async () => {
  const completedStage = {
    ...output("").metrics,
    ttftMs: 100, totalMs: 1100, decodeMs: 1000,
    promptTokens: 500, completionTokens: 101, thinkingTokens: 20, answerTokens: 81,
    prefillTokensPerSec: 5000, decodeTokensPerSec: 100,
  };
  const prefillingNextStage = {
    ...averageMetrics([]),
    ttftMs: null, totalMs: 400, decodeMs: 0,
    promptTokens: 2000, completionTokens: 0, thinkingTokens: 0, answerTokens: 0,
    tokenCountSource: "estimated" as const,
  };
  const combined = sumStageMetrics([completedStage, prefillingNextStage]);
  assert.ok(combined);
  assert.equal(combined.totalMs, 1500);
  assert.equal(combined.ttftMs, 100);
  assert.equal(combined.prefillTokensPerSec, 5000);
  assert.equal(combined.decodeTokensPerSec, 100);

  const liveUpdates: Array<{ combinedTotalMs: number; stageTotalMs?: number }> = [];
  const firstTokens: number[] = [];
  let count = 0;
  await runVisualGeneration({
    ...options, mode: "html",
    onFirstToken: (ms) => { firstTokens.push(ms); },
    onMetrics: (combinedMetrics, stageMetrics) => {
      liveUpdates.push({ combinedTotalMs: combinedMetrics.totalMs, stageTotalMs: stageMetrics?.totalMs });
    },
    runner: async (input) => {
      count += 1;
      input.onFirstToken?.(20 * count);
      input.onMetrics?.({ ...output("").metrics, totalMs: 50 });
      const answer = count === 1 ? plan : html(count - 1);
      return output(answer);
    },
    onStages: () => {},
  });
  assert.deepEqual(firstTokens, [20]);
  assert.deepEqual(liveUpdates, [
    { combinedTotalMs: 50, stageTotalMs: 50 },
    { combinedTotalMs: 150, stageTotalMs: 50 },
    { combinedTotalMs: 250, stageTotalMs: 50 },
    { combinedTotalMs: 350, stageTotalMs: 50 },
  ]);
});

test("runChat streams live metrics using SSE chunk counts, hides live prefill, and finalizes from usage", async (t) => {
  const server = http.createServer(async (_req, res) => {
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    for (const token of ["2", "0", "4", "8", " ", "tok", "\n", "step"]) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: token } }] })}\n\n`);
    }
    await new Promise((resolve) => setTimeout(resolve, 260));
    for (const token of ["final", " ", "ans", "wer"]) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: token } }] })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 120, completion_tokens: 12 } })}\n\n`);
    res.end("data: [DONE]\n\n");
  }).listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((err) => err ? reject(err) : resolve());
    server.closeAllConnections();
  }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  // Single-token-per-chunk streaming trusts chunk count directly.
  assert.equal(resolveStreamTokens("2048 tok\nstep", 8), 8);
  // Batched multi-token chunks fall back to BPE estimation.
  assert.ok(resolveStreamTokens("This is a long batched response with 2048 tokens and many words", 1) > 10);
  // Pathological char-by-char fake streaming falls back to BPE estimation.
  assert.ok(resolveStreamTokens("implementation details overview", 31) < 10);

  const liveSnapshots: Array<{
    ttftMs: number | null;
    totalMs: number;
    completionTokens: number;
    thinkingTokens: number;
    prefillTokensPerSec: number | null;
  }> = [];
  const result = await runChat({
    ...options,
    model: { ...options.model, baseUrl: `http://127.0.0.1:${address.port}/v1`, modelId: "test" },
    onMetrics: (metrics) => {
      liveSnapshots.push({
        ttftMs: metrics.ttftMs,
        totalMs: metrics.totalMs,
        completionTokens: metrics.completionTokens,
        thinkingTokens: metrics.thinkingTokens,
        prefillTokensPerSec: metrics.prefillTokensPerSec,
      });
    },
  });
  const countAfterFinish = liveSnapshots.length;
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.ok(countAfterFinish >= 2, `expected at least 2 live snapshots, got ${countAfterFinish}`);
  assert.equal(liveSnapshots.length, countAfterFinish);
  assert.ok(liveSnapshots.every((snap) => snap.prefillTokensPerSec === null));
  assert.ok(liveSnapshots.some((snap) => snap.ttftMs != null && snap.thinkingTokens === 8));
  assert.equal(result.metrics.tokenCountSource, "usage");
  assert.equal(result.metrics.completionTokens, 12);
  assert.ok(result.metrics.prefillTokensPerSec != null && result.metrics.prefillTokensPerSec > 0);
});

test("runChat estimates final token counts from the same text regardless of response batching without usage", async (t) => {
  const reasoning = [" Think", " it", " through"];
  const answer = [" The", " test", " is", " over"];
  const combined = { reasoning_content: reasoning.join(""), content: answer.join("") };
  const separate = [
    ...reasoning.map((reasoning_content) => ({ reasoning_content })),
    ...answer.map((content) => ({ content })),
  ];
  const server = http.createServer((req, res) => {
    if (req.url === "/json/chat/completions") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: combined }] }));
      return;
    }
    const deltas = req.url === "/separate/chat/completions" ? separate : [combined];
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    for (const delta of deltas) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`);
    }
    res.end("data: [DONE]\n\n");
  });
  server.listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((err) => err ? reject(err) : resolve());
    server.closeAllConnections();
  }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  for (const format of ["separate", "batched", "json"]) {
    const result = await runChat({
      ...options,
      model: { ...options.model, baseUrl: `http://127.0.0.1:${address.port}/${format}`, modelId: "test" },
    });
    assert.equal(result.thinkingText, combined.reasoning_content, format);
    assert.equal(result.answerText, combined.content, format);
    assert.equal(result.metrics.tokenCountSource, "estimated", format);
    assert.equal(result.metrics.thinkingTokens, 3, format);
    assert.equal(result.metrics.answerTokens, 4, format);
    assert.equal(result.metrics.completionTokens, 7, format);
  }
});
