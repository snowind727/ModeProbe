import http from "node:http";
import path from "node:path";
import type { ViteDevServer } from "vite";
import { createProbeApp } from "./app";
import { REPO_ROOT, ensureDataDirs } from "./services/storage";

const port = Number(process.env.PORT || 3456);
const isDev = process.env.NODE_ENV !== "production";
const app = createProbeApp({ staticDir: isDev ? false : undefined });

async function attachFrontend(server: http.Server): Promise<ViteDevServer | undefined> {
  if (!isDev) return;
  process.env.VITE_MIDDLEWARE = "1";
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: path.join(REPO_ROOT, "client"),
    appType: "spa",
    server: {
      middlewareMode: true,
      hmr: { server },
    },
  });
  app.use(vite.middlewares);
  return vite;
}

await ensureDataDirs();
const server = http.createServer(app);
server.requestTimeout = 0;
server.headersTimeout = 0;
const vite = await attachFrontend(server);

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(`端口 ${port} 已被占用。先停掉旧的 ModelProbe，再执行 npm run dev。`);
    console.error(`可以运行：lsof -nP -iTCP:${port} -sTCP:LISTEN`);
    process.exit(1);
  }
  throw err;
});

server.listen(port, "127.0.0.1", () => {
  const mode = isDev ? "development" : "production";
  console.log(`ModelProbe listening on http://127.0.0.1:${port} (${mode})`);
});

async function shutdown() {
  await vite?.close();
  server.closeAllConnections?.();
  server.close(() => process.exit(0));
}

process.once("SIGINT", () => {
  void shutdown();
});
process.once("SIGTERM", () => {
  void shutdown();
});
