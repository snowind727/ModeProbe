/**
 * DSH Host：把 ModelProbe 挂到 DSH 自己的 Web 服务上。
 * 打开侧边栏即可使用，不需要再单独执行 npm run dev。
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOUNT = "/api/model-probe";

export const inject = ["webServer"];

function rewriteMountedUrl(rawUrl) {
  const target = new URL(rawUrl || "/", "http://127.0.0.1");
  let pathname = target.pathname;
  if (pathname === MOUNT || pathname.startsWith(`${MOUNT}/`)) {
    pathname = pathname.slice(MOUNT.length) || "/";
    if (!pathname.startsWith("/")) pathname = `/${pathname}`;
  }
  return `${pathname}${target.search}`;
}

function sendHtml(res, status, html) {
  const body = Buffer.from(html);
  res.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "content-length": String(body.length),
    "cache-control": "no-store",
    "x-frame-options": "ALLOWALL",
    "content-security-policy": "frame-ancestors *",
  });
  res.end(body);
}

export async function apply(ctx) {
  let app;
  try {
    const server = await tsImport(path.join(PLUGIN_DIR, "../server/src/app.ts"), import.meta.url);
    const storage = await tsImport(path.join(PLUGIN_DIR, "../server/src/services/storage.ts"), import.meta.url);
    await storage.ensureDataDirs();
    app = server.createProbeApp();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    ctx.effect(() => ctx.webServer.register({
      kind: "prefix",
      path: MOUNT,
      handler(_req, res) {
        sendHtml(res, 500, `<!doctype html><meta charset="utf-8"><body style="font:14px/1.6 system-ui;padding:40px">
          <h2>ModelProbe 插件没有加载成功</h2><pre>${escapeHtml(message)}</pre>
          <p>在项目目录执行 <code>npm install</code> 后再重启 DeepSeek Harness。</p></body>`);
      },
    }));
    return;
  }

  ctx.effect(() => ctx.webServer.register({
    kind: "prefix",
    path: MOUNT,
    handler(req, res) {
      req.url = rewriteMountedUrl(req.url);
      app(req, res);
    },
  }));
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
