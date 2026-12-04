/** 在不开放 allow-same-origin 的前提下录制沙盒内的 Canvas。 */
export function buildRecordingBridge(channelId: string): string {
  const id = JSON.stringify(channelId).replace(/</g, "\\u003c");
  return `<script>(function () {
  var cid = ${id};
  var active = null;
  var contexts = [];
  var NativeAudioContext = window.AudioContext || window.webkitAudioContext;
  var audioPrototype = window.AudioNode && window.AudioNode.prototype;
  var nativeConnect = audioPrototype && audioPrototype.connect;
  var nativeDisconnect = audioPrototype && audioPrototype.disconnect;
  function warnAudio() {
    if (active) post("mp-recording-audio-warning", active.session, { message: "当前页面的音频无法完整捕获，请确认视频声音后再保存" });
  }
  function attachAudio(mix, state) {
    if (!mix || mix.sources.has(state) || state.context.state === "closed") return;
    var source = mix.context.createMediaStreamSource(state.bus.stream);
    source.connect(mix.destination);
    mix.sources.set(state, source);
  }
  function audioState(context) {
    if (!context || typeof context.createMediaStreamDestination !== "function" || context.state === "closed") return null;
    var state = contexts.find(function (item) { return item.context === context; });
    if (state) return state;
    state = { context: context, bus: context.createMediaStreamDestination(), connections: new WeakMap() };
    contexts.push(state);
    if (active && active.audio) attachAudio(active.audio, state);
    context.addEventListener("statechange", function () {
      if (context.state !== "closed") return;
      contexts = contexts.filter(function (item) { return item !== state; });
      state.bus.stream.getTracks().forEach(function (track) { track.stop(); });
      if (active && active.audio && active.audio.sources.has(state)) {
        active.audio.sources.get(state).disconnect();
        active.audio.sources.delete(state);
      }
    });
    return state;
  }
  // 旁路复制最终送往扬声器的信号，保留页面原有播放、增益和静音行为。
  if (nativeConnect && nativeDisconnect) {
    audioPrototype.connect = function (destination, output) {
      var result = nativeConnect.apply(this, arguments);
      try {
        if (this.context && destination === this.context.destination) {
          var state = audioState(this.context);
          var port = output || 0;
          if (state) {
            var ports = state.connections.get(this);
            if (!ports || !ports.has(port)) {
              nativeConnect.call(this, state.bus, port, 0);
              if (!ports) {
                ports = new Set();
                state.connections.set(this, ports);
              }
              ports.add(port);
            }
          }
        }
      } catch (_) { warnAudio(); }
      return result;
    };
    audioPrototype.disconnect = function (destination, output) {
      var result = nativeDisconnect.apply(this, arguments);
      try {
        var state = contexts.find(function (item) { return item.context === this.context; }, this);
        var ports = state && state.connections.get(this);
        if (ports) {
          if (arguments.length === 0) {
            state.connections.delete(this);
          } else if (typeof destination === "number") {
            ports.delete(destination);
            if (!ports.size) state.connections.delete(this);
          } else if (destination === this.context.destination) {
            if (typeof output === "number") {
              if (ports.has(output)) {
                try { nativeDisconnect.call(this, state.bus, output, 0); } catch (_) {}
                ports.delete(output);
                if (!ports.size) state.connections.delete(this);
              }
            } else {
              ports.forEach(function (port) {
                try { nativeDisconnect.call(this, state.bus, port, 0); } catch (_) {}
              }, this);
              state.connections.delete(this);
            }
          }
        }
      } catch (_) { warnAudio(); }
      return result;
    };
  }
  function releaseAudio(mix) {
    if (!mix) return;
    mix.sources.forEach(function (source) { source.disconnect(); });
    mix.sources.clear();
    mix.context.close().catch(function () {});
  }
  function recordingAudio(stream) {
    if (!NativeAudioContext || !nativeConnect || !nativeDisconnect) return null;
    var context = new NativeAudioContext();
    var mix = { context: context, destination: context.createMediaStreamDestination(), sources: new Map() };
    try {
      contexts.forEach(function (state) { attachAudio(mix, state); });
      mix.destination.stream.getAudioTracks().forEach(function (track) { stream.addTrack(track); });
      context.resume().catch(function () { warnAudio(); });
      return mix;
    } catch (error) { releaseAudio(mix); throw error; }
  }
  function resumeRecordingAudio() {
    if (active && active.audio && active.audio.context.state === "suspended") active.audio.context.resume().catch(function () { warnAudio(); });
  }
  window.addEventListener("pointerdown", resumeRecordingAudio, true);
  window.addEventListener("keydown", resumeRecordingAudio, true);
  function post(type, session, extra, transfer) {
    var message = Object.assign({ type: type, id: cid, session: session }, extra || {});
    window.parent.postMessage(message, "*", transfer || []);
  }
  function release(record) {
    if (record.released) return;
    record.released = true;
    clearTimeout(record.encoderTimer);
    record.cleanups.forEach(function (cleanup) { cleanup(); });
    record.cleanups = [];
    if (record.stream) record.stream.getTracks().forEach(function (track) { track.stop(); });
    releaseAudio(record.audio);
    record.audio = null;
    if (active === record) active = null;
  }
  function cancel(record) {
    record.discard = true;
    if (record.recorder && record.recorder.state !== "inactive") record.recorder.stop();
    release(record);
  }
  function findCanvas() {
    return Array.from(document.querySelectorAll("canvas")).filter(function (canvas) {
      var box = canvas.getBoundingClientRect();
      return canvas.width >= 2 && canvas.height >= 2 && box.width > 1 && box.height > 1;
    }).sort(function (a, b) {
      var x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
      return y.width * y.height - x.width * x.height;
    })[0];
  }
  function waitForCanvas(record) {
    return new Promise(function (resolve, reject) {
      var deadline = Date.now() + 20000, timer;
      function cleanup() { clearTimeout(timer); reject(new Error("录制已取消")); }
      record.cleanups.push(cleanup);
      function check() {
        if (record.discard) return cleanup();
        var canvas = findCanvas();
        if (canvas) { resolve(canvas); return; }
        if (Date.now() >= deadline) { reject(new Error("未找到可录制的画布，请等待 3D 场景加载后重试")); return; }
        timer = setTimeout(check, 50);
      }
      check();
    });
  }
  function waitForAudio(record) {
    if (!record.audio || record.audio.context.state === "running") return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var context = record.audio.context, button, timer, finished = false;
      function cleanup() {
        clearTimeout(timer);
        context.removeEventListener("statechange", check);
        if (button) button.remove();
      }
      function check() {
        if (finished) return;
        if (context.state === "running") { finished = true; cleanup(); resolve(); }
        else if (context.state === "closed") { finished = true; cleanup(); reject(new Error("音频初始化失败，请重新打开预览后录制")); }
      }
      record.cleanups.push(function () { cleanup(); if (!finished) { finished = true; reject(new Error("录制已取消")); } });
      context.addEventListener("statechange", check);
      function resume() { context.resume().then(check).catch(function () {}); }
      resume();
      timer = setTimeout(function () {
        if (finished) return;
        button = document.createElement("button");
        button.textContent = "点击画面开始有声录制";
        button.style.cssText = "position:fixed;inset:0;z-index:2147483647;width:100%;height:100%;border:0;background:rgba(8,15,25,.55);color:white;font:600 18px system-ui;cursor:pointer;backdrop-filter:blur(2px)";
        button.onclick = function (event) { event.stopPropagation(); resume(); };
        document.body.appendChild(button);
        post("mp-recording-awaiting-gesture", record.session, { message: "首次有声录制需要点击画面，以启用浏览器音频" });
      }, 150);
      check();
    });
  }
  function nextFrame(record) {
    return new Promise(function (resolve, reject) {
      record.cleanups.push(function () { reject(new Error("录制已取消")); });
      requestAnimationFrame(function () { requestAnimationFrame(resolve); });
    });
  }
  window.addEventListener("message", async function (event) {
    var data = event.data;
    if (event.source !== window.parent || !data || data.type !== "mp-recording-command" || data.id !== cid) return;
    if (data.command === "cancel") {
      if (active && active.session === data.session) cancel(active);
      return;
    }
    if (data.command === "stop") {
      if (active && active.session === data.session && active.recorder && active.recorder.state !== "inactive") active.recorder.stop();
      return;
    }
    if (data.command !== "start" || active || typeof data.session !== "string") return;
    var record = { recorder: null, stream: null, audio: null, session: data.session, chunks: [], bytes: 0, discard: false, released: false, cleanups: [], encoderTimer: null };
    active = record;
    post("mp-recording-preparing", record.session);
    function fail(error) {
      if (record.discard || record.released) return;
      post("mp-recording-error", record.session, { message: error && error.message ? String(error.message).slice(0, 200) : "录制启动失败" });
      cancel(record);
    }
    try {
      if (typeof MediaRecorder === "undefined") throw new Error("当前浏览器不支持画布录制，请使用新版 Chrome、Edge 或 Safari");
      var canvas = await waitForCanvas(record);
      if (record.discard) return;
      if (typeof canvas.captureStream !== "function") throw new Error("当前浏览器不支持画布录制");
      record.stream = canvas.captureStream(30);
      record.audio = recordingAudio(record.stream);
      await waitForAudio(record);
      await nextFrame(record);
      if (record.discard) return;
      var hasAudio = !!record.audio;
      var formats = hasAudio
        ? ["video/mp4;codecs=avc1.640033,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
        : ["video/mp4;codecs=avc1.640033", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
      function startEncoder(from) {
        var recorder, index;
        for (index = from; index < formats.length; index++) {
          if (!MediaRecorder.isTypeSupported(formats[index])) continue;
          try { recorder = new MediaRecorder(record.stream, { mimeType: formats[index], videoBitsPerSecond: 8000000, audioBitsPerSecond: 128000 }); break; } catch (_) {}
        }
        if (!recorder) throw new Error("当前浏览器没有可用的视频编码器");
        record.recorder = recorder; record.chunks = []; record.bytes = 0;
        function retry(error) {
          if (record.discard || record.recorder !== recorder) return;
          clearTimeout(record.encoderTimer);
          record.recorder = null;
          if (recorder.state !== "inactive") { try { recorder.stop(); } catch (_) {} }
          if (!record.bytes && index + 1 < formats.length) {
            post("mp-recording-retrying", record.session, { message: "正在切换兼容的视频编码，请稍候" });
            try { startEncoder(index + 1); } catch (nextError) { fail(nextError); }
          } else fail(error);
        }
        recorder.onstart = function () {
          if (record.discard || record.recorder !== recorder) return;
          clearTimeout(record.encoderTimer);
          post("mp-recording-started", record.session);
          if (!hasAudio) post("mp-recording-audio-warning", record.session, { message: "当前浏览器无法捕获页面音频，本次仅录制画面" });
        };
        recorder.ondataavailable = function (event) {
          if (record.discard || record.recorder !== recorder || !event.data || !event.data.size) return;
          record.chunks.push(event.data); record.bytes += event.data.size;
          if (record.bytes >= 256 * 1024 * 1024 && recorder.state !== "inactive") {
            post("mp-recording-limit", record.session, { message: "录制达到 256 MB，已自动结束，请保存视频" }); recorder.stop();
          }
        };
        recorder.onerror = function (event) { retry(event && event.error || new Error("视频编码失败，请重试录制")); };
        recorder.onstop = async function () {
          if (record.recorder !== recorder) return;
          release(record);
          if (record.discard) return;
          try {
            var mimeType = recorder.mimeType || (record.chunks[0] && record.chunks[0].type) || "video/webm";
            var blob = new Blob(record.chunks, { type: mimeType });
            if (!blob.size) throw new Error("没有捕获到视频帧，请等待场景开始渲染后重试");
            var buffer = await blob.arrayBuffer();
            post("mp-recording-complete", record.session, { buffer: buffer, mimeType: mimeType }, [buffer]);
          } catch (error) { post("mp-recording-error", record.session, { message: error.message || "视频生成失败" }); }
        };
        record.encoderTimer = setTimeout(function () { retry(new Error("视频编码器初始化超时")); }, 6000);
        try {
          recorder.start(1000);
          record.stream.getVideoTracks().forEach(function (track) {
            if (typeof track.requestFrame === "function") { try { track.requestFrame(); } catch (_) {} }
          });
        } catch (error) { retry(error); }
      }
      startEncoder(0);
    } catch (error) { fail(error); }
  });
  window.addEventListener("pagehide", function () {
    if (active) {
      post("mp-recording-error", active.session, { message: "预览已关闭或重新加载，录制已停止" });
      cancel(active);
    }
  });
})();</script>`;
}
