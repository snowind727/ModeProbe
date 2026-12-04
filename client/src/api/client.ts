import type {
  DiscoveredModel,
  ModelConfigView,
  RunRecord,
  RunStreamEvent,
  RunSummary,
  StartRunRequest,
  TestCase,
} from "@shared/types";

/** 嵌在 DSH 里时页面位于此前缀下，接口也走同一前缀；单独打开 3456 时为空。 */
const DSH_MOUNT = "/api/model-probe";

export function apiRoot(): string {
  if (typeof window === "undefined") return "";
  const path = window.location.pathname;
  if (path === DSH_MOUNT || path.startsWith(`${DSH_MOUNT}/`)) return DSH_MOUNT;
  return "";
}

function apiUrl(path: string): string {
  return `${apiRoot()}${path}`;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error((data && data.error) || res.statusText || "请求失败");
  }
  return data as T;
}

export const api = {
  models: () => request<ModelConfigView[]>(apiUrl("/api/models")),
  createModel: (body: unknown) => request<ModelConfigView>(apiUrl("/api/models"), { method: "POST", body: JSON.stringify(body) }),
  updateModel: (id: string, body: unknown) => request<ModelConfigView>(apiUrl(`/api/models/${id}`), { method: "PUT", body: JSON.stringify(body) }),
  deleteModel: (id: string) => request<{ ok: boolean }>(apiUrl(`/api/models/${id}`), { method: "DELETE" }),
  discover: (body: { baseUrl: string; apiKey?: string; modelConfigId?: string; preset?: string }) =>
    request<{ models: DiscoveredModel[] }>(apiUrl("/api/models/discover"), { method: "POST", body: JSON.stringify(body) }),
  ping: (id: string) => request<{ ok: boolean; latencyMs: number; error?: string }>(apiUrl(`/api/models/${id}/ping`), { method: "POST" }),
  cases: () => request<TestCase[]>(apiUrl("/api/cases")),
  createCase: (body: TestCase) => request<TestCase>(apiUrl("/api/cases"), { method: "POST", body: JSON.stringify(body) }),
  updateCase: (id: string, body: TestCase) => request<TestCase>(apiUrl(`/api/cases/${id}`), { method: "PUT", body: JSON.stringify(body) }),
  reorderCases: (ids: string[]) => request<TestCase[]>(apiUrl("/api/cases/order"), { method: "PUT", body: JSON.stringify({ ids }) }),
  deleteCase: (id: string) => request<{ ok: boolean }>(apiUrl(`/api/cases/${id}`), { method: "DELETE" }),
  runs: (signal?: AbortSignal) => request<RunSummary[]>(apiUrl("/api/runs"), { signal }),
  run: (id: string) => request<RunRecord>(apiUrl(`/api/runs/${id}`)),
  stopRunModel: (runId: string, modelId: string) =>
    request<{ ok: boolean }>(apiUrl(`/api/runs/${runId}/stop-model`), { method: "POST", body: JSON.stringify({ modelId }) }),
  deleteRun: (id: string) => request<{ ok: boolean }>(apiUrl(`/api/runs/${id}`), { method: "DELETE" }),
  deleteRuns: (ids: string[]) => request<{ ok: boolean }>(apiUrl("/api/runs/batch-delete"), { method: "POST", body: JSON.stringify({ ids }) }),
  clearRuns: () => request<{ ok: boolean }>(apiUrl("/api/runs"), { method: "DELETE" }),
};

export async function convertRecordingToMp4(recording: Blob, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(apiUrl("/api/recordings/mp4"), {
    method: "POST", headers: { "Content-Type": recording.type.startsWith("video/mp4") ? "video/mp4" : "video/webm" }, body: recording, signal,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(result?.error ?? `视频转换失败（HTTP ${response.status}）`);
  }
  if (!response.headers.get("Content-Type")?.startsWith("video/mp4")) throw new Error("服务未返回有效的 MP4 视频");
  return response.blob();
}

export async function streamRun(
  body: StartRunRequest,
  signal: AbortSignal,
  onEvent: (event: RunStreamEvent) => void,
): Promise<void> {
  const res = await fetch(apiUrl("/api/runs/stream"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    let message = text || `HTTP ${res.status}`;
    try {
      message = JSON.parse(text).error || message;
    } catch {
      /* 保持原文 */
    }
    throw new Error(message);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let splitAt = buffer.indexOf("\n\n");
    while (splitAt >= 0) {
      const raw = buffer.slice(0, splitAt);
      buffer = buffer.slice(splitAt + 2);
      const data = raw
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (data) onEvent(JSON.parse(data) as RunStreamEvent);
      splitAt = buffer.indexOf("\n\n");
    }
  }
}
