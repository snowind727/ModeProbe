import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface ProcessMemorySample {
  processMemoryMb: number | null;
  processMemoryDeltaMb: number | null;
}

export interface MemorySampler {
  stop: () => Promise<ProcessMemorySample>;
}

function round1(value: number): number {
  return Number(value.toFixed(1));
}

function parseLocalPort(baseUrl: string): number | null {
  try {
    const parsed = new URL(baseUrl);
    const host = parsed.hostname.toLowerCase();
    if (!["127.0.0.1", "localhost", "0.0.0.0", "::1"].includes(host)) return null;
    if (parsed.port) {
      const num = Number(parsed.port);
      return Number.isInteger(num) && num > 0 ? num : null;
    }
    return parsed.protocol === "https:" ? 443 : 80;
  } catch {
    return null;
  }
}

async function findListenerPids(port: number): Promise<number[]> {
  try {
    const { stdout } = await execFileAsync(
      "lsof",
      ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"],
      { timeout: 2000 },
    );
    return stdout
      .split(/\s+/)
      .map((item) => Number(item.trim()))
      .filter((pid) => Number.isInteger(pid) && pid > 0);
  } catch {
    return [];
  }
}

interface ProcessTreeSnapshot {
  pids: number[];
  rssTotalMb: number | null;
}

async function readProcessTree(rootPids: number[]): Promise<ProcessTreeSnapshot> {
  if (!rootPids.length) return { pids: [], rssTotalMb: null };
  try {
    const { stdout } = await execFileAsync("ps", ["-ax", "-o", "pid=,ppid=,rss="], {
      timeout: 2000,
      maxBuffer: 4 * 1024 * 1024,
    });
    const children = new Map<number, number[]>();
    const rssByPid = new Map<number, number>();
    for (const line of stdout.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length < 3) continue;
      const pid = Number(parts[0]);
      const ppid = Number(parts[1]);
      const rssKb = Number(parts[2]);
      if (!Number.isFinite(pid) || !Number.isFinite(ppid) || !Number.isFinite(rssKb)) continue;
      rssByPid.set(pid, rssKb);
      const list = children.get(ppid);
      if (list) list.push(pid);
      else children.set(ppid, [pid]);
    }

    const visited = new Set<number>();
    const queue = [...rootPids];
    let totalKb = 0;
    while (queue.length) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      const kb = rssByPid.get(current);
      if (typeof kb === "number") totalKb += kb;
      const kids = children.get(current);
      if (kids) queue.push(...kids);
    }

    return {
      pids: [...visited],
      rssTotalMb: totalKb > 0 ? round1(totalKb / 1024) : null,
    };
  } catch {
    return { pids: rootPids, rssTotalMb: null };
  }
}

function parseTopMemoryToMb(raw: string): number | null {
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)\s*([BKMGT])[+-]?$/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const unit = match[2].toUpperCase();
  if (unit === "T") return value * 1024 * 1024;
  if (unit === "G") return value * 1024;
  if (unit === "M") return value;
  if (unit === "K") return value / 1024;
  return value / (1024 * 1024);
}

async function readDarwinFootprintMb(pids: number[]): Promise<number | null> {
  if (process.platform !== "darwin" || !pids.length) return null;
  const targetPids = pids.slice(0, 32);
  const pidSet = new Set(targetPids);
  const args = ["-l", "1", "-stats", "pid,mem", ...targetPids.flatMap((pid) => ["-pid", String(pid)])];
  try {
    const { stdout } = await execFileAsync("/usr/bin/top", args, {
      timeout: 3000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const lines = stdout.split("\n");
    let inTable = false;
    let totalMb = 0;
    let matched = 0;
    for (const line of lines) {
      const trimmed = line.trim();
      if (!inTable) {
        if (/^PID\s+MEM\b/i.test(trimmed)) inTable = true;
        continue;
      }
      if (!trimmed) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length < 2) continue;
      const pid = Number(parts[0]);
      if (!pidSet.has(pid)) continue;
      const mb = parseTopMemoryToMb(parts[1]);
      if (mb != null) {
        totalMb += mb;
        matched += 1;
      }
    }
    return matched > 0 ? round1(totalMb) : null;
  } catch {
    return null;
  }
}

interface DualMemoryReading {
  footprintMb: number | null;
  rssMb: number | null;
}

async function sampleDualMemory(rootPids: number[]): Promise<DualMemoryReading> {
  const tree = await readProcessTree(rootPids);
  if (!tree.pids.length) return { footprintMb: null, rssMb: null };
  const footprintMb = await readDarwinFootprintMb(tree.pids);
  return { footprintMb, rssMb: tree.rssTotalMb };
}

/**
 * 采样本地推理引擎进程树在单次任务期间的内存增量（peak - baseline）与总峰值。
 * macOS 优先用 phys_footprint（包含 Metal/MLX 显存）；若大内存下 top 取整导致增量为 0，
 * 自动补充 RSS 细粒度增量，避免小幅增长被取整吞掉。
 */
export async function startProcessMemorySampler(baseUrl: string, isLocal: boolean): Promise<MemorySampler> {
  if (!isLocal) {
    return { stop: async () => ({ processMemoryMb: null, processMemoryDeltaMb: null }) };
  }
  const port = parseLocalPort(baseUrl);
  if (!port) {
    return { stop: async () => ({ processMemoryMb: null, processMemoryDeltaMb: null }) };
  }
  const pids = await findListenerPids(port);
  if (!pids.length) {
    return { stop: async () => ({ processMemoryMb: null, processMemoryDeltaMb: null }) };
  }

  const base = await sampleDualMemory(pids);
  let peakFootprint = base.footprintMb;
  let peakRss = base.rssMb;
  let stopped = false;
  let inflight = false;

  const absorb = (reading: DualMemoryReading) => {
    if (reading.footprintMb != null && (peakFootprint == null || reading.footprintMb > peakFootprint)) {
      peakFootprint = reading.footprintMb;
    }
    if (reading.rssMb != null && (peakRss == null || reading.rssMb > peakRss)) {
      peakRss = reading.rssMb;
    }
  };

  const sampleOnce = async () => {
    if (stopped || inflight) return;
    inflight = true;
    try {
      absorb(await sampleDualMemory(pids));
    } finally {
      inflight = false;
    }
  };

  const timer = setInterval(() => {
    void sampleOnce();
  }, 300);

  return {
    stop: async () => {
      stopped = true;
      clearInterval(timer);
      absorb(await sampleDualMemory(pids));

      const processMemoryMb = peakFootprint ?? peakRss;
      if (processMemoryMb == null) {
        return { processMemoryMb: null, processMemoryDeltaMb: null };
      }

      const footprintDelta =
        peakFootprint != null && base.footprintMb != null
          ? round1(Math.max(0, peakFootprint - base.footprintMb))
          : null;
      const rssDelta =
        peakRss != null && base.rssMb != null
          ? round1(Math.max(0, peakRss - base.rssMb))
          : null;

      // 若 phys_footprint 因超过 10G 被 top 取整为 0 增量，则用细粒度 RSS 增量兜底
      const processMemoryDeltaMb =
        footprintDelta != null && (footprintDelta > 0 || rssDelta == null)
          ? footprintDelta
          : rssDelta ?? footprintDelta;

      return { processMemoryMb, processMemoryDeltaMb };
    },
  };
}
