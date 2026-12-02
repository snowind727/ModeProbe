import assert from "node:assert/strict";
import { fork, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import http from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { averageMetrics } from "../server/src/services/llmRunner";
import { startProcessMemorySampler } from "../server/src/services/processMemory";

const MB = 1024 * 1024;

if (process.argv.includes("--fixture")) {
  // Simulate loaded weights before recording the baseline, then a temporary KV allocation.
  const weights = Buffer.alloc(256 * MB, 1);
  let temporary: Buffer | undefined;
  const server = http.createServer((_req, res) => res.end("ok"));
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    if (address && typeof address !== "string") process.send?.(address.port);
  });
  process.on("message", (command) => {
    if (command === "allocate") temporary = Buffer.alloc(96 * MB, 1);
    if (command === "free") {
      temporary = undefined;
      global.gc?.();
    }
    // Keep the fixture's model weights reachable throughout the test.
    process.send?.({ weights: weights.length, temporary: temporary?.length ?? 0 });
  });
} else {
  async function command(child: ChildProcess, value: string) {
    const reply = once(child, "message");
    child.send(value);
    await reply;
  }

  const child = fork(fileURLToPath(import.meta.url), ["--fixture"], {
    execArgv: ["--import", "tsx", "--expose-gc"],
    stdio: ["ignore", "ignore", "inherit", "ipc"],
  });
  let sampler: Awaited<ReturnType<typeof startProcessMemorySampler>> | undefined;
  try {
    const [port] = await once(child, "message");
    sampler = await startProcessMemorySampler(`http://127.0.0.1:${port}`, true);
    await command(child, "allocate");
    await delay(1000);
    await command(child, "free");
    await delay(500);
    const stopped = sampler.stop();
    assert.strictEqual(sampler.stop(), stopped, "stop must await the same final reading");
    const memory = await stopped;
    assert.ok(memory.processMemoryBaselineMb! >= 240, "loaded weights must be included in the baseline");
    assert.ok(memory.processMemoryDeltaMb! >= 80, "must retain the peak even after temporary memory is freed");
    assert.ok(memory.processMemoryDeltaMb! < 140, "must exclude the 256 MB of loaded weights from the delta");
    assert.ok(Math.abs(memory.processMemoryMb! - memory.processMemoryBaselineMb! - memory.processMemoryDeltaMb!) < 0.2);
    assert.ok(memory.processMemorySource === "footprint" || memory.processMemorySource === "rss");
    console.log("Transient allocation captured; loaded weights excluded:", memory);

    // Reusing an allocation that already exists at baseline must not count it again.
    await command(child, "allocate");
    sampler = await startProcessMemorySampler(`http://127.0.0.1:${port}`, true);
    await delay(600);
    const reused = await sampler.stop();
    assert.ok(reused.processMemoryDeltaMb! < 32, "existing cached memory must not be counted again");
    console.log("Reused memory excluded:", reused.processMemoryDeltaMb, "MB");

    const empty = averageMetrics([]);
    const averaged = averageMetrics([
      { ...empty, processMemoryMb: 17000, processMemoryBaselineMb: 15000, processMemoryDeltaMb: 2000, processMemorySource: "footprint" },
      { ...empty, processMemoryMb: 23000, processMemoryBaselineMb: 22000, processMemoryDeltaMb: 1000, processMemorySource: "rss" },
    ]);
    assert.equal(averaged.processMemoryDeltaMb, 2000);
    assert.equal(averaged.processMemoryMb, 17000);
    assert.equal(averaged.processMemoryBaselineMb, 15000);
    assert.equal(averaged.processMemorySource, "footprint");
    console.log("Repeated runs preserve peak/baseline/source from the same attempt");
    const remote = await startProcessMemorySampler("https://example.com/v1", false);
    assert.equal((await remote.stop()).processMemoryDeltaMb, null);
  } finally {
    await sampler?.stop();
    const exited = once(child, "exit");
    child.kill();
    await exited;
  }
}
