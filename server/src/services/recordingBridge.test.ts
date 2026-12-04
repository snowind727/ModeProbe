import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { buildRecordingBridge } from "../../../shared/recordingBridge";

function bridgeEnvironment(options: { mp4?: boolean; missingCanvas?: boolean; audio?: boolean; coldAudio?: boolean; failMp4?: boolean } = {}) {
  const handlers = new Map<string, (event?: unknown) => void>();
  const messages: Array<{ type: string; mimeType?: string; buffer?: ArrayBuffer; message?: string; session?: string }> = [];
  const recorders: Recorder[] = [];
  let stoppedTracks = 0;
  let capturedCanvas = "";
  let audioUnlocked = !options.coldAudio;
  let now = Date.now();
  const buttons: Array<{ textContent: string; style: { cssText: string }; removed: boolean; onclick?: (event: { stopPropagation(): void }) => void; remove(): void }> = [];
  type Track = { kind: string; stopped: boolean; stop(): void };
  const track = (kind: string): Track => ({ kind, stopped: false, stop() { this.stopped = true; stoppedTracks += 1; } });
  const tracks = [track("video")];
  const stream = {
    getTracks: () => tracks, getAudioTracks: () => tracks.filter((item) => item.kind === "audio"),
    getVideoTracks: () => tracks.filter((item) => item.kind === "video"), addTrack: (value: Track) => tracks.push(value),
  };
  type CaptureStream = typeof stream;
  const audioContexts: AudioContext[] = [];
  class AudioNode {
    connections: Array<{ destination: AudioNode; output: number }> = [];
    constructor(readonly context: AudioContext) {}
    connect(destination: AudioNode, output = 0) {
      if (!this.connections.some((item) => item.destination === destination && item.output === output)) this.connections.push({ destination, output });
      return destination;
    }
    disconnect(destination?: AudioNode | number, output?: number) {
      if (destination == null) this.connections = [];
      else this.connections = this.connections.filter((item) => typeof destination === "number" ? item.output !== destination
        : item.destination !== destination || (output != null && item.output !== output));
    }
  }
  class AudioContext {
    destination = new AudioNode(this);
    state = options.coldAudio ? "suspended" : "running";
    sourceNodes: AudioNode[] = [];
    listeners: Array<() => void> = [];
    constructor() { audioContexts.push(this); }
    createMediaStreamDestination() {
      const audioTrack = track("audio");
      return Object.assign(new AudioNode(this), { stream: { getTracks: () => [audioTrack], getAudioTracks: () => [audioTrack] } });
    }
    createMediaStreamSource(_stream: unknown) { const node = new AudioNode(this); this.sourceNodes.push(node); return node; }
    addEventListener(_type: string, callback: () => void) { this.listeners.push(callback); }
    removeEventListener(_type: string, callback: () => void) { this.listeners = this.listeners.filter((item) => item !== callback); }
    resume() {
      if (!audioUnlocked) return new Promise<void>(() => {});
      this.state = "running"; this.listeners.forEach((callback) => callback()); return Promise.resolve();
    }
    close() { this.state = "closed"; this.listeners.forEach((callback) => callback()); return Promise.resolve(); }
  }
  const canvas = (id: string, width: number, height: number) => ({
    width, height, getBoundingClientRect: () => ({ width, height }),
    captureStream: (fps: number) => { assert.equal(fps, 30); capturedCanvas = id; return stream; },
  });
  class Recorder {
    static isTypeSupported(type: string) { return options.failMp4 || (options.mp4 === false ? type.startsWith("video/webm") : type.startsWith("video/mp4")); }
    state = "inactive";
    mimeType: string;
    ondataavailable?: (event: { data: Blob }) => void;
    onstop?: () => Promise<void>;
    onstart?: () => void;
    onerror?: (event?: { error: Error }) => void;
    constructor(readonly stream: CaptureStream, config: { mimeType: string }) { this.mimeType = config.mimeType; recorders.push(this); }
    start() {
      this.state = "recording";
      queueMicrotask(() => {
        if (options.failMp4 && this.mimeType.startsWith("video/mp4")) this.onerror?.({ error: new Error("Cold MP4 encoder failure") });
        else this.onstart?.();
      });
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3, 4])], { type: this.mimeType }) });
      void this.onstop?.();
    }
  }
  const parent = { postMessage: (message: typeof messages[number]) => { messages.push(message); } };
  const window = {
    parent, addEventListener: (type: string, callback: (event?: unknown) => void) => handlers.set(type, callback),
    ...(options.audio ? { AudioNode, AudioContext } : {}),
  };
  vm.runInNewContext(buildRecordingBridge("channel").slice(8, -9), {
    window, document: {
      querySelectorAll: () => options.missingCanvas ? [] : [canvas("small", 20, 20), canvas("scene", 640, 480)],
      createElement: () => ({ textContent: "", style: { cssText: "" }, removed: false, remove() { this.removed = true; } }),
      body: { appendChild: (button: typeof buttons[number]) => { buttons.push(button); } },
    },
    MediaRecorder: Recorder, Blob, ArrayBuffer, Uint8Array,
    Date: { now: () => now }, queueMicrotask,
    requestAnimationFrame: (callback: () => void) => setImmediate(callback),
    setTimeout: (callback: () => void, ms: number) => setTimeout(callback, ms).unref(), clearTimeout,
  });
  const command = (name: string, session = "session", source: unknown = parent) => handlers.get("message")?.({
    source, data: { type: "mp-recording-command", id: "channel", session, command: name },
  });
  return {
    messages, recorders, command, handlers, audioContexts,
    createAudioContext: () => new AudioContext(), createAudioNode: (context: AudioContext) => new AudioNode(context),
    flush: async () => { for (let index = 0; index < 8; index += 1) await new Promise(setImmediate); },
    showCanvas: () => { options.missingCanvas = false; },
    advance: (milliseconds: number) => { now += milliseconds; },
    activateAudio: () => { audioUnlocked = true; const button = buttons.at(-1); handlers.get("pointerdown")?.(); button?.onclick?.({ stopPropagation() {} }); },
    buttons,
    canvas: () => capturedCanvas, stoppedTracks: () => stoppedTracks,
  };
}

test("canvas bridge records the largest canvas in MP4 and releases tracks at stop", async () => {
  const env = bridgeEnvironment();
  env.command("start");
  await env.flush();
  assert.equal(env.canvas(), "scene");
  assert.ok(env.messages.some((message) => message.type === "mp-recording-started"));
  assert.ok(env.recorders[0].mimeType.startsWith("video/mp4"));
  env.command("stop");
  await new Promise(setImmediate);
  const complete = env.messages.find((message) => message.type === "mp-recording-complete");
  assert.ok(complete);
  assert.equal(complete.buffer?.byteLength, 4);
  assert.equal(complete.session, "session");
  assert.equal(env.stoppedTracks(), 1);
});

test("bridge falls back to WebM and ignores commands from other sources or sessions", async () => {
  const env = bridgeEnvironment({ mp4: false });
  env.command("start", "session", {});
  assert.equal(env.recorders.length, 0);
  env.command("start");
  await env.flush();
  assert.ok(env.recorders[0].mimeType.startsWith("video/webm"));
  env.command("stop", "other");
  assert.equal(env.recorders[0].state, "recording");
  env.command("cancel");
  await new Promise(setImmediate);
  assert.ok(!env.messages.some((message) => message.type === "mp-recording-complete"));
  assert.ok(env.stoppedTracks() > 0);
});

test("missing canvases time out cleanly and page exit releases the recorder", async () => {
  const missing = bridgeEnvironment({ missingCanvas: true });
  missing.command("start");
  missing.advance(21_000);
  await new Promise((resolve) => setTimeout(resolve, 70));
  assert.match(missing.messages.find((message) => message.type === "mp-recording-error")!.message!, /等待 3D 场景/);
  const env = bridgeEnvironment();
  env.command("start");
  await env.flush();
  env.handlers.get("pagehide")?.();
  assert.equal(env.recorders[0].state, "inactive");
  assert.ok(env.stoppedTracks() > 0);
});

test("Web Audio is mixed into a stable audio track, including contexts created after recording starts", async () => {
  const env = bridgeEnvironment({ audio: true });
  const first = env.createAudioContext();
  const gain = env.createAudioNode(first);
  assert.equal(gain.connect(first.destination), first.destination);
  assert.equal(gain.connections.length, 2); // 原扬声器连接＋录制旁路。
  env.command("start");
  await env.flush();
  const recorder = env.recorders[0];
  assert.equal(recorder.stream.getAudioTracks().length, 1);
  const mixer = env.audioContexts[1];
  assert.equal(mixer.sourceNodes.length, 1);
  const later = env.createAudioContext();
  env.createAudioNode(later).connect(later.destination);
  assert.equal(mixer.sourceNodes.length, 2);
  assert.equal(recorder.stream.getAudioTracks().length, 1);
  env.command("stop");
  await new Promise(setImmediate);
  assert.equal(first.state, "running");
  assert.equal(later.state, "running");
  assert.equal(mixer.state, "closed");
  assert.equal(recorder.stream.getAudioTracks()[0].stopped, true);
  assert.ok(gain.connections.some((item) => item.destination === first.destination));
});

test("disconnecting audio outputs removes their recording routes and closed contexts do not end the mix", async () => {
  const env = bridgeEnvironment({ audio: true, mp4: false });
  const context = env.createAudioContext();
  const source = env.createAudioNode(context);
  source.connect(context.destination);
  source.connect(context.destination);
  assert.equal(source.connections.length, 2);
  source.disconnect(context.destination);
  assert.equal(source.connections.length, 0);
  source.connect(context.destination);
  env.command("start");
  await env.flush();
  assert.match(env.recorders[0].mimeType, /opus/);
  const mixer = env.audioContexts[1];
  await context.close();
  assert.equal(mixer.sourceNodes[0].connections.length, 0);
  assert.equal(env.recorders[0].stream.getAudioTracks()[0].stopped, false);
  assert.equal(env.recorders[0].state, "recording");
  mixer.state = "suspended";
  env.handlers.get("pointerdown")?.();
  assert.equal(mixer.state, "running");
  env.command("cancel");
});

test("lack of audio capture capability is reported instead of silently claiming to record sound", async () => {
  const env = bridgeEnvironment();
  env.command("start");
  await env.flush();
  assert.ok(env.messages.some((message) => message.type === "mp-recording-audio-warning"));
  env.command("cancel");
});

test("the first start waits for a late canvas and duplicate startup messages do not create extra recorders", async () => {
  const env = bridgeEnvironment({ missingCanvas: true });
  env.command("start"); env.command("start");
  await env.flush();
  assert.equal(env.recorders.length, 0);
  assert.ok(!env.messages.some((message) => message.type === "mp-recording-error"));
  env.showCanvas();
  await new Promise((resolve) => setTimeout(resolve, 70));
  await env.flush();
  assert.equal(env.recorders.length, 1);
  assert.ok(env.messages.some((message) => message.type === "mp-recording-started"));
  env.command("cancel");
});

test("a suspended first-use audio context waits for a scene click instead of starting an unusable recorder", async () => {
  const env = bridgeEnvironment({ audio: true, coldAudio: true });
  env.command("start");
  await env.flush();
  await new Promise((resolve) => setTimeout(resolve, 180));
  assert.equal(env.recorders.length, 0);
  assert.ok(env.messages.some((message) => message.type === "mp-recording-awaiting-gesture"));
  assert.equal(env.buttons.length, 1);
  env.activateAudio();
  await env.flush();
  assert.equal(env.buttons[0].removed, true);
  assert.equal(env.recorders.length, 1);
  assert.ok(env.messages.some((message) => message.type === "mp-recording-started"));
  assert.ok(!env.messages.some((message) => message.type === "mp-recording-error"));
  env.command("cancel");
});

test("a first MP4 encoder failure falls back to WebM without requiring a second recording click", async () => {
  const env = bridgeEnvironment({ failMp4: true });
  env.command("start");
  await env.flush();
  assert.equal(env.recorders.length, 3);
  assert.ok(env.recorders.at(-1)!.mimeType.startsWith("video/webm"));
  assert.ok(env.messages.some((message) => message.type === "mp-recording-retrying"));
  assert.ok(env.messages.some((message) => message.type === "mp-recording-started"));
  assert.ok(env.recorders.at(-1)!.stream.getTracks().every((track) => !track.stopped));
  env.command("stop");
  await env.flush();
  assert.ok(env.messages.find((message) => message.type === "mp-recording-complete")?.mimeType?.startsWith("video/webm"));
});

test("port-specific and zero-argument disconnect update bypass state cleanly", async () => {
  const env = bridgeEnvironment({ audio: true, mp4: false });
  const context = env.createAudioContext();
  const source = env.createAudioNode(context);
  source.connect(context.destination, 0);
  source.connect(context.destination, 1);
  assert.equal(source.connections.length, 4);
  source.disconnect(context.destination, 1);
  assert.equal(source.connections.length, 2);
  source.disconnect(0);
  assert.equal(source.connections.length, 0);
  source.connect(context.destination, 0);
  assert.equal(source.connections.length, 2);
  source.disconnect();
  assert.equal(source.connections.length, 0);
  source.connect(context.destination);
  assert.equal(source.connections.length, 2);
});
