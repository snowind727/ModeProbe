import express from "express";
import fs from "node:fs";
import path from "node:path";
import { casesRouter } from "./routes/cases";
import { modelsRouter } from "./routes/models";
import { runsRouter } from "./routes/runs";
import { recordingsRouter } from "./routes/recordings";
import { HttpError, REPO_ROOT } from "./services/storage";

/** DSH 插件挂载前缀。页面和 /api 都在这下面，不占用 3456。 */
export const DSH_MOUNT = "/api/model-probe";

export function createProbeApp(options?: { staticDir?: string | false }): express.Express {
  const app = express();
  const staticDir = options?.staticDir === undefined ? path.join(REPO_ROOT, "client", "dist") : options.staticDir;

  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Frame-Options", "ALLOWALL");
    res.setHeader("Content-Security-Policy", "frame-ancestors *");
    next();
  });
  app.use(express.json({ limit: "50mb" }));

  app.use("/api/models", modelsRouter);
  app.use("/api/cases", casesRouter);
  app.use("/api/runs", runsRouter);
  app.use("/api/recordings", recordingsRouter);

  if (staticDir !== false) {
    attachStatic(app, staticDir);
  }

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : "服务器内部错误";
    res.status(status).json({ error: message });
  });

  return app;
}

function attachStatic(app: express.Express, distDir: string): void {
  if (!fs.existsSync(distDir)) {
    app.use((req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      res.status(503).type("html").send(missingDistHtml());
    });
    return;
  }

  app.use(express.static(distDir, { index: "index.html", dotfiles: "deny" }));
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(distDir, "index.html"));
  });
}

function missingDistHtml(): string {
  return `<!doctype html><meta charset="utf-8"><body style="font:14px/1.6 system-ui;padding:40px;background:#0c1220;color:#e2e8f0">
    <h2>ModelProbe 还没有构建前端</h2>
    <p>在项目目录执行 <code>npm run build</code>，然后重新打开这个面板。</p>
  </body>`;
}
