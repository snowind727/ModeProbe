import assert from "node:assert/strict";
import test from "node:test";
import type { ApiProtocol } from "../../../shared/types";
import { presentModel } from "./llmRunner";
import { buildChatRequest } from "./protocols";

function request(protocol: ApiProtocol, maxTokens?: number, stream = true) {
  return buildChatRequest({
    protocol,
    baseUrl: "http://localhost:8000/v1",
    modelId: "test-model",
    messages: [{ role: "user", content: "hello" }],
    maxTokens,
    stream,
  }).body;
}

function outputLimit(body: Record<string, unknown>, protocol: ApiProtocol) {
  if (protocol === "gemini") {
    return (body.generationConfig as Record<string, unknown>).maxOutputTokens;
  }
  return body[protocol === "openai-responses" ? "max_output_tokens" : "max_tokens"];
}

for (const protocol of ["openai-completions", "openai-responses", "gemini"] as const) {
  test(`${protocol}: unset output limit is omitted from the request`, () => {
    for (const stream of [true, false]) {
      const body = request(protocol, undefined, stream);
      assert.equal(outputLimit(body, protocol), undefined);
      assert.doesNotMatch(JSON.stringify(body), /"(?:max_tokens|max_output_tokens|maxOutputTokens)"/);
    }
  });
}

for (const protocol of ["openai-completions", "openai-responses", "anthropic-messages", "gemini"] as const) {
  test(`${protocol}: explicit output limits and warmup limit are preserved`, () => {
    for (const limit of [1, 8192]) {
      assert.equal(outputLimit(request(protocol, limit), protocol), limit);
    }
  });
}

test("Anthropic requires an explicit limit instead of silently supplying a default", () => {
  assert.throws(() => request("anthropic-messages"), /Anthropic Messages.*max_tokens/);
});

test("invalid limits are rejected instead of being sent to the engine", () => {
  for (const limit of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => request("openai-completions", limit), /正整数/);
  }
});

test("model discovery does not populate context or output overrides", () => {
  const model = presentModel({ id: "local-model", reasoning_efforts: ["high"] });
  assert.ok(model);
  assert.equal(model.contextWindow, undefined);
  assert.equal(model.maxTokens, undefined);
  assert.deepEqual(model.reasoningEfforts, [{ level: "high", apiValue: "high" }]);
});
