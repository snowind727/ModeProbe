import type { TestCase } from "../../../shared/types";
import { estimateTokens } from "./llmRunner";

const MODULES = [
  "scheduler/kv-cache",
  "runtime/metal-pool",
  "gateway/sse-router",
  "storage/wal-writer",
  "inference/prefill-batch",
  "telemetry/sampler",
  "tokenizer/bpe-fast",
  "memory/paged-arena",
];

const EVENTS = [
  "batch_flush 批次合并完成，吞吐维持稳定，未触发显存交换",
  "kv_block_alloc 分配连续显存页，碎片率低于阈值，缓存命中率平稳",
  "prefill_chunk 分片计算完成，等待队列长度回落至正常区间",
  "thermal_check 机身温度处于安全区间，核心频率未发生降频",
  "stream_emit 首字延迟记录已写入环形缓冲区，客户端连接健康",
  "gc_sweep 释放已完成请求的临时张量，统一内存压力保持绿色",
];

const NOTES = [
  "warning: p99_latency_spike_detected during concurrent prefill window",
  "info: paged attention block table compacted cleanly with zero stalls",
  "metric: unified_memory_headroom remained sufficient under sustained decode",
  "notice: cache prefix invalidated intentionally for cold prefill measurement",
];

function buildLogBlock(index: number, seed: number): string {
  const mod = MODULES[(index + seed) % MODULES.length];
  const evt = EVENTS[(index * 3 + seed) % EVENTS.length];
  const note = NOTES[(index * 5 + seed) % NOTES.length];
  const latency = 12 + ((index * 17 + seed * 7) % 145);
  const memMb = 4200 + ((index * 131 + seed * 29) % 2800);
  const kvPct = 18 + ((index * 11 + seed * 3) % 74);
  return `#${String(index + 1).padStart(4, "0")} [${mod}] latency=${latency}ms rss=${memMb}MB kv_util=${kvPct}% | ${evt} (${note})`;
}

/**
 * 为 context-speed 用例动态生成贴近目标 token 数的中英混合技术日志上下文。
 * 每次请求头部都会注入唯一随机 nonce，防止本地引擎（oMLX / llama.cpp）命中 Prefix Cache 导致 TTFT 失真。
 */
export function buildContextMessages(
  messages: TestCase["messages"],
  targetTokens: number,
): TestCase["messages"] {
  const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const seed = Math.floor(Math.random() * 997);
  const baseTokens = messages.reduce(
    (sum, msg) => sum + estimateTokens(msg.content.replace("{{CONTEXT}}", "")),
    0,
  );
  const header = `[probe-nonce: ${nonce} | target_context: ${targetTokens} tokens]\n`;
  const budget = Math.max(64, targetTokens - baseTokens - estimateTokens(header));

  const lines: string[] = [];
  let accTokens = 0;
  let idx = 0;
  while (accTokens < budget) {
    const line = buildLogBlock(idx, seed);
    lines.push(line);
    accTokens += estimateTokens(line);
    idx += 1;
  }

  const contextBody = `${header}${lines.join("\n")}`;
  let replaced = false;
  const built = messages.map((msg) => {
    if (msg.content.includes("{{CONTEXT}}")) {
      replaced = true;
      return { ...msg, content: msg.content.replace("{{CONTEXT}}", contextBody) };
    }
    return { ...msg };
  });

  if (!replaced && built.length > 0) {
    const last = built[built.length - 1];
    built[built.length - 1] = { ...last, content: `${contextBody}\n\n${last.content}` };
  }
  return built;
}
