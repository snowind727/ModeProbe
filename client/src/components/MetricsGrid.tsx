import type { SpeedMetrics } from "@shared/types";
import { Clock, Cpu, Gauge, Layers, MemoryStick, Zap } from "lucide-react";
import type { ReactNode } from "react";

interface Props {
  metrics?: SpeedMetrics;
  liveTtftMs?: number | null;
  isLocal?: boolean;
  compact?: boolean;
  hotTtft?: boolean;
  hotDecode?: boolean;
  hotPrefill?: boolean;
  showMemoryDelta?: boolean;
}

function splitMs(ms?: number | null): { num: string; unit: string } {
  if (ms == null || !Number.isFinite(ms)) return { num: "—", unit: "" };
  if (ms < 1000) return { num: `${Math.round(ms)}`, unit: "ms" };
  return { num: (ms / 1000).toFixed(2), unit: "s" };
}

function splitSpeed(value?: number | null, estimated?: boolean, decimals = 1): { num: string; unit: string } {
  if (value == null || !Number.isFinite(value)) return { num: "—", unit: "" };
  return {
    num: `${estimated ? "~" : ""}${value.toFixed(decimals)}`,
    unit: "tok/s",
  };
}

function splitMemoryDelta(deltaMb?: number | null): {
  num: string;
  unit: string;
} {
  if (deltaMb == null || !Number.isFinite(deltaMb)) {
    return { num: "—", unit: "" };
  }
  const safe = Math.max(0, deltaMb);
  const num = safe === 0 ? "0" : safe >= 1024 ? `+${(safe / 1024).toFixed(2)}` : `+${Math.round(safe)}`;
  const unit = safe >= 1024 ? "GB" : "MB";
  return { num, unit };
}

export function MetricsGrid({
  metrics,
  liveTtftMs,
  isLocal,
  compact,
  hotTtft,
  hotDecode,
  hotPrefill,
}: Props) {
  const estimated = metrics?.tokenCountSource === "estimated";
  const ttft = splitMs(metrics?.ttftMs ?? liveTtftMs);
  const decode = splitSpeed(metrics?.decodeTokensPerSec, estimated, 1);
  const prefill = splitSpeed(metrics?.prefillTokensPerSec, estimated, 0);
  const total = splitMs(metrics?.totalMs);
  const showMemory = !!isLocal;
  const memory = showMemory ? splitMemoryDelta(metrics?.processMemoryDeltaMb) : null;

  return (
    <div
      className={`grid gap-2.5 ${
        compact
          ? "grid-cols-2 sm:grid-cols-3"
          : showMemory
            ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
            : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      }`}
    >
      <KpiTile
        icon={<Zap size={12} />}
        label="首字延迟"
        num={ttft.num}
        unit={ttft.unit}
        hot={hotTtft}
      />
      <KpiTile
        icon={<Gauge size={12} />}
        label="Token 输出速度"
        num={decode.num}
        unit={decode.unit}
        hot={hotDecode}
        primary
      />
      <KpiTile
        icon={<Cpu size={12} />}
        label="预填充速度"
        num={prefill.num}
        unit={prefill.unit}
        hot={hotPrefill}
      />
      <KpiTile
        icon={<Clock size={12} />}
        label="总耗时"
        num={total.num}
        unit={total.unit}
      />
      <TokenTile metrics={metrics} />
      {memory && (
        <KpiTile
          icon={<MemoryStick size={12} />}
          label="内存增量"
          num={memory.num}
          unit={memory.unit}
        />
      )}
    </div>
  );
}

function KpiTile({
  icon,
  label,
  num,
  unit,
  sub,
  hot,
  primary,
}: {
  icon: ReactNode;
  label: string;
  num: string;
  unit: string;
  sub?: string;
  hot?: boolean;
  primary?: boolean;
}) {
  return (
    <div
      className={`flex min-w-0 flex-col justify-between rounded-xl border px-3 py-2.5 transition-colors ${
        hot
          ? "border-emerald-400/45 bg-emerald-500/[0.07] dark:border-emerald-400/35 dark:bg-emerald-400/[0.08]"
          : primary
            ? "border-accent/30 bg-accent/[0.05] dark:border-accent/25 dark:bg-accent/[0.06]"
            : "border-line/80 bg-surface/65 dark:border-white/[0.07] dark:bg-white/[0.025]"
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-fg-muted">
          <span className={`shrink-0 ${hot ? "text-emerald-500 dark:text-emerald-300" : primary ? "text-accent" : "text-fg-faint"}`}>
            {icon}
          </span>
          <span>{label}</span>
        </span>
        {sub && (
          <span className="shrink-0 whitespace-nowrap rounded bg-panel/80 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-fg-muted dark:bg-white/[0.06]">
            {sub}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1 whitespace-nowrap">
        <span
          className={`font-mono text-lg font-semibold leading-none tracking-tight tabular-nums sm:text-[19px] ${
            hot
              ? "text-emerald-600 dark:text-emerald-300"
              : primary && num !== "—"
                ? "text-accent-text dark:text-cyan-200"
                : "text-fg-strong"
          }`}
        >
          {num}
        </span>
        {unit && <span className="font-mono text-[11px] font-normal text-fg-muted">{unit}</span>}
      </div>
    </div>
  );
}

function TokenTile({ metrics }: { metrics?: SpeedMetrics }) {
  const prefix = metrics?.tokenCountSource === "estimated" ? "~" : "";
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-xl border border-line/80 bg-surface/65 px-3 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.025]">
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-fg-muted">
        <span className="shrink-0 text-fg-faint">
          <Layers size={12} />
        </span>
        <span>Token</span>
      </span>
      {metrics ? (
        <div className="mt-2 flex flex-wrap items-baseline gap-x-1 gap-y-0.5 whitespace-nowrap font-mono tabular-nums">
          <span className="inline-flex items-baseline gap-0.5">
            <span className="text-base font-semibold leading-none tracking-tight text-fg-strong sm:text-[18px]">
              {prefix}
              {metrics.answerTokens}
            </span>
            <span className="text-[11px] text-fg-muted">输出</span>
          </span>
          {metrics.thinkingTokens > 0 && (
            <>
              <span className="text-[11px] text-fg-faint">｜</span>
              <span className="inline-flex items-baseline gap-0.5">
                <span className="text-sm font-semibold leading-none text-amber-600 dark:text-amber-300">
                  {metrics.thinkingTokens}
                </span>
                <span className="text-[11px] text-fg-muted">思考</span>
              </span>
            </>
          )}
        </div>
      ) : (
        <div className="mt-2 font-mono text-lg font-semibold leading-none text-fg-strong sm:text-[19px]">—</div>
      )}
    </div>
  );
}
