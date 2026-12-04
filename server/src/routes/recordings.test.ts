import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createProbeApp } from "../app";
import { convertRecordingToMp4 } from "../services/videoConversion";

test("conversion rejects invalid video and reports a missing converter", async () => {
  await assert.rejects(convertRecordingToMp4(Buffer.from("not a video")), /有效的.*视频/);
  const previous = process.env.MODELPROBE_FFMPEG_PATH;
  process.env.MODELPROBE_FFMPEG_PATH = path.join(os.tmpdir(), "missing-modelprobe-ffmpeg", "ffmpeg");
  try {
    await assert.rejects(convertRecordingToMp4(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0])), /安装 FFmpeg/);
  } finally {
    if (previous == null) delete process.env.MODELPROBE_FFMPEG_PATH; else process.env.MODELPROBE_FFMPEG_PATH = previous;
  }
});

test("recording API normalizes VP9 WebM and MP4 to H.264/AAC with stable frame rate and audible audio", async (t) => {
  const binary = process.env.MODELPROBE_FFMPEG_PATH || "ffmpeg";
  if (spawnSync(binary, ["-version"], { stdio: "ignore" }).status !== 0) { t.skip("FFmpeg is not installed"); return; }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "modelprobe-video-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const server = createProbeApp({ staticDir: false }).listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((err) => err ? reject(err) : resolve()); server.closeAllConnections();
  }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/api/recordings/mp4`;
  const wrong = await fetch(url, { method: "POST", headers: { "Content-Type": "video/webm" }, body: "invalid" });
  assert.equal(wrong.status, 400); await wrong.json();
  for (const { extension, withAudio } of [
    { extension: "webm", withAudio: false },
    { extension: "webm", withAudio: true },
    { extension: "mp4", withAudio: false },
    { extension: "mp4", withAudio: true },
  ]) {
    const source = path.join(dir, `source-${withAudio}.${extension}`);
    const destination = path.join(dir, `result-${extension}-${withAudio}.mp4`);
    execFileSync(binary, [
      "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=blue:s=64x48:r=10",
      ...(withAudio ? ["-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000"] : []),
      "-t", "0.4", "-c:v", "libvpx-vp9", ...(withAudio ? ["-c:a", "libopus"] : []), source,
    ]);
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": `video/${extension}` }, body: await fs.readFile(source) });
    assert.equal(response.status, 200);
    assert.ok(response.headers.get("Content-Type")?.startsWith("video/mp4"));
    const result = Buffer.from(await response.arrayBuffer());
    assert.equal(result.subarray(4, 8).toString(), "ftyp");
    await fs.writeFile(destination, result);
    execFileSync(binary, ["-hide_banner", "-loglevel", "error", "-i", destination, "-f", "null", "-"], { stdio: "pipe" });
    const probe = spawnSync(binary, ["-hide_banner", "-i", destination, "-f", "null", "-"], { encoding: "utf8" });
    assert.equal(probe.status, 0);
    assert.match(probe.stderr, /Video: h264/);
    assert.match(probe.stderr, /30 fps/);
    assert.doesNotMatch(probe.stderr, /non monotonically increasing/);
    if (withAudio) {
      assert.match(probe.stderr, /Audio: aac/);
      const samples = execFileSync(binary, [
        "-hide_banner", "-loglevel", "error", "-i", destination, "-map", "0:a:0", "-t", "0.3", "-ac", "1", "-ar", "8000", "-f", "s16le", "-",
      ], { stdio: "pipe" });
      let peak = 0;
      for (let offset = 0; offset + 1 < samples.length; offset += 2) peak = Math.max(peak, Math.abs(samples.readInt16LE(offset)));
      assert.ok(peak > 100, "converted MP4 must contain an audible signal, not merely a silent audio track");
    }
  }
});
