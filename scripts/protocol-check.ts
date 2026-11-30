import http from "node:http";
import type { AddressInfo } from "node:net";
import type { ApiProtocol } from "../shared/types";
import { runChat } from "../server/src/services/llmRunner";

function listen(handler: http.RequestListener): Promise<{ server: http.Server; port: number }> {
  const server = http.createServer(handler);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: (server.address() as AddressInfo).port }));
  });
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString();
}

const failures: string[] = [];
function check(cond: unknown, message: string) {
  if (!cond) failures.push(message);
}

async function expectProtocol(protocol: ApiProtocol, path: string, respond: (res: http.ServerResponse) => void, assertBody: (body: any, req: http.IncomingMessage) => void) {
  let seen: any = null;
  let headers: http.IncomingMessage["headers"] = {};
  let url = "";
  const { server, port } = await listen(async (req, res) => {
    url = req.url ?? "";
    headers = req.headers;
    seen = JSON.parse(await readBody(req) || "{}");
    respond(res);
  });
  try {
    const result = await runChat({
      model: {
        id: "p",
        name: "p",
        preset: "custom",
        protocol,
        isLocal: true,
        baseUrl: `http://127.0.0.1:${port}${path}`,
        apiKey: "secret-key",
        modelId: "demo-model",
        createdAt: new Date().toISOString(),
      },
      messages: [
        { role: "system", content: "sys" },
        { role: "user", content: "hi" },
      ],
      maxTokens: 128,
      reasoningEffort: "high",
      timeoutSec: 5,
    });
    assertBody(seen, { headers, url } as http.IncomingMessage);
    check(result.answerText.includes("ANSWER"), `${protocol} 没有解析出正文: ${result.answerText}`);
    check(result.thinkingText.includes("THINK"), `${protocol} 没有解析出思考: ${result.thinkingText}`);
  } finally {
    await new Promise((resolve) => server.close(() => resolve(undefined)));
  }
}

async function main() {
  await expectProtocol("openai-completions", "/v1", (res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end('data: {"choices":[{"delta":{"reasoning_content":"THINK","content":"ANSWER"}}]}\n\ndata: [DONE]\n\n');
  }, (body, req) => {
    check(String((req as any).url).endsWith("/v1/chat/completions"), "completions 路径不对");
    check(body.messages?.[1]?.content === "hi", "completions messages 不对");
    check(body.reasoning_effort === "high", `completions 推理参数不对 ${body.reasoning_effort}`);
    check(body.stream_options?.include_usage === true, "completions 没有 include_usage");
    check(String((req as any).headers.authorization) === "Bearer secret-key", "completions 鉴权头不对");
  });

  await expectProtocol("openai-responses", "/v1", (res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end('data: {"type":"response.reasoning_summary_text.delta","delta":"THINK"}\n\ndata: {"type":"response.output_text.delta","delta":"ANSWER"}\n\n');
  }, (body, req) => {
    check(String((req as any).url).endsWith("/v1/responses"), `responses 路径不对 ${(req as any).url}`);
    check(body.input?.[1]?.content === "hi", "responses input 不对");
    check(body.reasoning?.effort === "high", `responses 推理参数不对 ${JSON.stringify(body.reasoning)}`);
    check(body.max_output_tokens === 128, "responses 没有 max_output_tokens");
    check(!("reasoning_effort" in body), "responses 不该带 chat completions 的 reasoning_effort");
  });

  await expectProtocol("anthropic-messages", "", (res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end('data: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"THINK"}}\n\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"ANSWER"}}\n\n');
  }, (body, req) => {
    check(String((req as any).url) === "/v1/messages", `anthropic 路径不对 ${(req as any).url}`);
    check(body.system === "sys", "anthropic system 没拆出去");
    check(body.messages?.[0]?.content === "hi", "anthropic messages 不对");
    check(body.output_config?.effort === "high", `anthropic effort 不对 ${JSON.stringify(body.output_config)}`);
    check(body.thinking?.type === "adaptive", "anthropic thinking 类型不对");
    check((req as any).headers["x-api-key"] === "secret-key", "anthropic 缺少 x-api-key");
    check((req as any).headers["anthropic-version"] === "2023-06-01", "anthropic 缺少 version");
    check(!(req as any).headers.authorization, "anthropic 不该用 Bearer");
  });

  await expectProtocol("gemini", "/v1beta", (res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end('data: {"candidates":[{"content":{"parts":[{"thought":true,"text":"THINK"},{"text":"ANSWER"}]}}]}\n\n');
  }, (body, req) => {
    const url = String((req as any).url);
    check(url.includes("/models/demo-model:streamGenerateContent"), `gemini 路径不对 ${url}`);
    check(url.includes("alt=sse"), "gemini 没有 SSE 标记");
    check(body.contents?.[0]?.parts?.[0]?.text === "hi", "gemini contents 不对");
    check(body.systemInstruction?.parts?.[0]?.text === "sys", "gemini system 不对");
    check(body.generationConfig?.thinkingConfig?.thinkingLevel === "high", `gemini 推理等级不对 ${JSON.stringify(body.generationConfig)}`);
    check((req as any).headers["x-goog-api-key"] === "secret-key", "gemini 缺少 api key 头");
  });

  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
  console.log("protocol smoke ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
