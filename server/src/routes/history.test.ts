import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { RunRecord, RunSummary } from "../../../shared/types";
import { createProbeApp } from "../app";
import { RUNS_DIR, saveRun } from "../services/storage";

test("history API lists lightweight summaries, replays full data and deletes only the selected fixtures", async (t) => {
  const ids = [0, 1].map(() => `test-history-${randomUUID()}`);
  t.after(async () => {
    for (const id of ids) await fs.rm(path.join(RUNS_DIR, `${id}.json`), { force: true });
  });
  for (const id of ids) {
    const record: RunRecord = {
      id, createdAt: "2099-01-01T00:00:00.000Z", status: "completed",
      request: { caseIds: ["visual"], executionMode: "sequential", warmup: false, repeatCount: 1 },
      cases: [{ id: "visual", title: "History fixture", kind: "visual", renderMode: "html" }],
      models: [{ id: "model", name: "Test model", isLocal: true }],
      results: [{
        caseId: "visual", modelId: "model", modelName: "Test model", status: "completed",
        thinkingText: "PRIVATE_THINKING", answerText: "PRIVATE_HTML", rawContent: "PRIVATE_RAW",
      }],
    };
    await saveRun(record);
  }
  const server = createProbeApp({ staticDir: false }).listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((err) => err ? reject(err) : resolve());
    server.closeAllConnections();
  }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/api/runs`;
  const list = await (await fetch(url)).json() as RunSummary[];
  for (const id of ids) {
    const item = list.find((row) => row.id === id);
    assert.ok(item);
    assert.equal(item.results[0].hasAnswer, true);
    assert.doesNotMatch(JSON.stringify(item), /PRIVATE_/);
  }
  const replay = await (await fetch(`${url}/${ids[0]}`)).json() as RunRecord;
  assert.equal(replay.results[0].thinkingText, "PRIVATE_THINKING");
  assert.equal(replay.results[0].answerText, "PRIVATE_HTML");
  const single = await fetch(`${url}/${ids[0]}`, { method: "DELETE" });
  assert.equal(single.status, 200);
  await single.json();
  assert.equal((await fetch(`${url}/${ids[0]}`)).status, 404);
  const batch = await fetch(`${url}/batch-delete`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [ids[1]] }),
  });
  assert.equal(batch.status, 200);
  await batch.json();
  assert.equal((await fetch(`${url}/${ids[1]}`)).status, 404);
});
